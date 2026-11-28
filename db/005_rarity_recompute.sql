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
--   4. tier_number from COALESCE(blended_rarity, prior_rarity)
--
-- prior_strength defaults to 20: twenty correct answers on a prompt weigh
-- observations and the fame prior equally. No other blend weights are used.
--
--   psql -d park_the_bus -v ON_ERROR_STOP=1 -f db/005_rarity_recompute.sql
--   SELECT recompute_prompt_answer_rarity();

CREATE OR REPLACE FUNCTION recompute_prompt_answer_rarity(
  p_prior_strength integer DEFAULT 20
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

  UPDATE prompt_answers
  SET tier_number = tier_for_rarity(COALESCE(blended_rarity, prior_rarity));

  GET DIAGNOSTICS updated = ROW_COUNT;
  RETURN updated;
END;
$$;

COMMENT ON FUNCTION recompute_prompt_answer_rarity(integer) IS
  'Issue #27. Refresh observed_count, blend with the fame prior, and set tiers. Safe to miss.';
