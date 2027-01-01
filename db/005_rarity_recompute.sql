-- Nightly rarity recompute. Issue #27.
-- Apply after db/004_tier_assignment.sql.
--
-- Today's puzzle is still the daily_puzzles row for the UTC date. This job
-- only refreshes rarity. A missed run cannot take the game down.
--
-- For each prompt answer:
--   1. observed_count = correct submissions matched to that entity
--   2. prior_rarity   = fame prior (unchanged mapping from #21)
--   3. When the prompt has any correct submissions:
--        share            = observed_count / prompt total
--        observed_rarity  = (1 - share) * 100
--        weight           = total / (total + prior_strength)
--        blended_rarity   = (1 - weight) * prior + weight * observed
--      Otherwise blended_rarity is cleared so the tier follows the prior.
--   4. tier_number, for prompts that are NOT in the puzzle for p_today:
--        observed rarity off (the default): tier_for_rarity(prior_rarity)
--        observed rarity on:                tier_for_rarity(COALESCE(blended_rarity, prior_rarity))
--      Prompts in today's puzzle keep their tier: points are fixed when the
--      UTC day starts, and this job runs at 03:00 inside that day. Issue #119.
--
-- observed_count and blended_rarity are written either way, so the data keeps
-- building up for the decision on switching observed rarity on (#120).
--
-- prior_strength defaults to 20: twenty correct answers on a prompt weigh
-- observations and the fame prior equally. No other blend weights are used.
--
-- p_today is a parameter so the API can pass its injected clock. The default
-- is for a manual call or a host cron.
--
--   psql -d park_the_bus -v ON_ERROR_STOP=1 -f db/005_rarity_recompute.sql
--   SELECT recompute_prompt_answer_rarity();

-- The signature changed in #119. Drop the old one so there is a single function.
DROP FUNCTION IF EXISTS recompute_prompt_answer_rarity(integer);

CREATE OR REPLACE FUNCTION recompute_prompt_answer_rarity(
  p_prior_strength integer DEFAULT 20,
  p_use_observed boolean DEFAULT false,
  p_today date DEFAULT (now() AT TIME ZONE 'utc')::date
)
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  strength integer;
  updated integer;
BEGIN
  IF p_prior_strength IS NULL OR p_prior_strength < 1 THEN
    RAISE EXCEPTION 'prior_strength must be a positive integer';
  END IF;
  IF p_use_observed IS NULL OR p_today IS NULL THEN
    RAISE EXCEPTION 'use_observed and today must not be null';
  END IF;
  strength := p_prior_strength;

  UPDATE prompt_answers AS pa
  SET observed_count = COALESCE(c.n, 0)
  FROM (
    SELECT prompt_id, matched_entity_id AS entity_id, count(*)::integer AS n
    FROM submissions
    WHERE correct
      AND matched_entity_id IS NOT NULL
    GROUP BY prompt_id, matched_entity_id
  ) AS c
  WHERE pa.prompt_id = c.prompt_id
    AND pa.entity_id = c.entity_id;

  UPDATE prompt_answers AS pa
  SET observed_count = 0
  WHERE NOT EXISTS (
    SELECT 1
    FROM submissions AS s
    WHERE s.correct
      AND s.prompt_id = pa.prompt_id
      AND s.matched_entity_id = pa.entity_id
  );

  UPDATE prompt_answers
  SET prior_rarity = prior_rarity_from_fame(fame);

  UPDATE prompt_answers AS pa
  SET blended_rarity = CASE
    WHEN t.total_n = 0 THEN NULL
    ELSE round(
      (1 - (t.total_n::numeric / (t.total_n + strength))) * pa.prior_rarity
      + (t.total_n::numeric / (t.total_n + strength))
        * (1 - pa.observed_count::numeric / t.total_n) * 100
    , 6)
  END
  FROM (
    SELECT prompt_id, coalesce(sum(observed_count), 0)::integer AS total_n
    FROM prompt_answers
    GROUP BY prompt_id
  ) AS t
  WHERE t.prompt_id = pa.prompt_id;

  UPDATE prompt_answers AS pa
  SET tier_number = tier_for_rarity(
    CASE WHEN p_use_observed THEN COALESCE(pa.blended_rarity, pa.prior_rarity)
         ELSE pa.prior_rarity END)
  WHERE NOT EXISTS (
    SELECT 1
    FROM daily_puzzle_prompts AS dpp
    WHERE dpp.prompt_id = pa.prompt_id
      AND dpp.puzzle_date = p_today
  );

  -- All prompt answers, including the ones whose tier was frozen today.
  SELECT count(*)::integer INTO updated FROM prompt_answers;
  RETURN updated;
END;
$$;

COMMENT ON FUNCTION recompute_prompt_answer_rarity(integer, boolean, date) IS
  'Issues #27 and #119. Refresh observed_count and the blend; set tiers from the fame prior, or from the blend when p_use_observed; never change the tiers of the puzzle for p_today. Safe to miss.';
