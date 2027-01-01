-- Smoke test for db/005_rarity_recompute.sql. Issues #27 and #119.
-- Apply 001, 004, and 005 first. Rolls back.
--
--   psql -d park_the_bus -v ON_ERROR_STOP=1 -f db/005_rarity_recompute_test.sql

BEGIN;

INSERT INTO entities (kind, canonical_name, disambiguation) VALUES
  ('player', 'Common Pick', NULL),
  ('player', 'Rare Pick', NULL);

INSERT INTO entity_aliases (entity_id, alias)
SELECT id, canonical_name FROM entities;

INSERT INTO prompts (prompt_text, answer_kind, difficulty, status)
VALUES ('Name a recompute sample', 'player', 2, 'reviewed');

INSERT INTO daily_puzzles (puzzle_date) VALUES (DATE '2026-11-23');

INSERT INTO daily_puzzle_prompts (puzzle_date, position, prompt_id)
SELECT DATE '2026-11-23', 1, id
FROM prompts WHERE prompt_text = 'Name a recompute sample';

INSERT INTO prompt_answers (prompt_id, entity_id, fame)
SELECT p.id, e.id, v.fame
FROM prompts AS p
CROSS JOIN (
  VALUES
    ('Common Pick', 5::smallint),
    ('Rare Pick', 1::smallint)
) AS v(canonical_name, fame)
JOIN entities AS e ON e.canonical_name = v.canonical_name
WHERE p.prompt_text = 'Name a recompute sample';

SELECT assign_prompt_answer_tiers();

INSERT INTO submissions (
  puzzle_date, prompt_id, session_id, raw_input,
  matched_entity_id, correct, points)
SELECT
  DATE '2026-11-23',
  p.id,
  gen_random_uuid(),
  e.canonical_name,
  e.id,
  true,
  10
FROM prompts AS p
CROSS JOIN entities AS e
CROSS JOIN generate_series(1, 9) AS g
WHERE p.prompt_text = 'Name a recompute sample'
  AND e.canonical_name = 'Common Pick';

INSERT INTO submissions (
  puzzle_date, prompt_id, session_id, raw_input,
  matched_entity_id, correct, points)
SELECT
  DATE '2026-11-23',
  p.id,
  gen_random_uuid(),
  e.canonical_name,
  e.id,
  true,
  100
FROM prompts AS p
JOIN entities AS e ON e.canonical_name = 'Rare Pick'
WHERE p.prompt_text = 'Name a recompute sample';

DO $$
DECLARE
  updated integer;
  common_count integer;
  rare_count integer;
  common_blend numeric;
  rare_blend numeric;
  common_tier smallint;
  rare_tier smallint;
  common_prior numeric;
BEGIN
  -- Observed rarity on, on a day that has no puzzle in this test.
  SELECT recompute_prompt_answer_rarity(20, true, DATE '2026-12-01') INTO updated;
  IF updated <> 2 THEN
    RAISE EXCEPTION 'expected two prompt_answers updated, got %', updated;
  END IF;

  SELECT pa.observed_count, pa.blended_rarity, pa.tier_number, pa.prior_rarity
  INTO common_count, common_blend, common_tier, common_prior
  FROM prompt_answers AS pa
  JOIN entities AS e ON e.id = pa.entity_id
  WHERE e.canonical_name = 'Common Pick';

  SELECT pa.observed_count, pa.blended_rarity, pa.tier_number
  INTO rare_count, rare_blend, rare_tier
  FROM prompt_answers AS pa
  JOIN entities AS e ON e.id = pa.entity_id
  WHERE e.canonical_name = 'Rare Pick';

  IF common_count IS DISTINCT FROM 9 OR rare_count IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'observed counts should be 9 and 1, got % and %', common_count, rare_count;
  END IF;

  IF common_prior IS DISTINCT FROM 0 THEN
    RAISE EXCEPTION 'fame 5 prior should stay 0, got %', common_prior;
  END IF;

  -- total 10, strength 20 → weight 10/30 = 1/3
  -- common share 0.9 → observed rarity 10 → blend (2/3)*0 + (1/3)*10 = 10/3
  -- rare share 0.1 → observed rarity 90 → blend (2/3)*100 + (1/3)*90 = 290/3
  IF common_blend IS DISTINCT FROM round(10::numeric / 3, 6) THEN
    RAISE EXCEPTION 'common blend expected round(10/3, 6), got %', common_blend;
  END IF;
  IF rare_blend IS DISTINCT FROM round(290::numeric / 3, 6) THEN
    RAISE EXCEPTION 'rare blend expected round(290/3, 6), got %', rare_blend;
  END IF;

  IF common_tier IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'common should stay Sunday League, got %', common_tier;
  END IF;
  IF rare_tier IS DISTINCT FROM 5 THEN
    RAISE EXCEPTION 'rare blend should land in Champions League, got %', rare_tier;
  END IF;
END;
$$;

-- No correct submissions → blend cleared, tier follows fame prior again.
DELETE FROM submissions;

DO $$
DECLARE
  rare_blend numeric;
  rare_tier smallint;
  rare_count integer;
BEGIN
  PERFORM recompute_prompt_answer_rarity(20, true, DATE '2026-12-01');

  SELECT pa.observed_count, pa.blended_rarity, pa.tier_number
  INTO rare_count, rare_blend, rare_tier
  FROM prompt_answers AS pa
  JOIN entities AS e ON e.id = pa.entity_id
  WHERE e.canonical_name = 'Rare Pick';

  IF rare_count IS DISTINCT FROM 0 OR rare_blend IS NOT NULL THEN
    RAISE EXCEPTION 'with no play, counts should be 0 and blend null';
  END IF;
  IF rare_tier IS DISTINCT FROM 6 THEN
    RAISE EXCEPTION 'fame 1 with no blend should be World Cup, got %', rare_tier;
  END IF;
END;
$$;

-- Issue #119. Put the submissions back: nine for Common Pick, one for Rare Pick.
INSERT INTO submissions (
  puzzle_date, prompt_id, session_id, raw_input,
  matched_entity_id, correct, points)
SELECT DATE '2026-11-23', p.id, gen_random_uuid(), e.canonical_name, e.id, true, 10
FROM prompts AS p
JOIN entities AS e ON e.canonical_name = 'Common Pick'
CROSS JOIN generate_series(1, 9)
WHERE p.prompt_text = 'Name a recompute sample';

INSERT INTO submissions (
  puzzle_date, prompt_id, session_id, raw_input,
  matched_entity_id, correct, points)
SELECT DATE '2026-11-23', p.id, gen_random_uuid(), e.canonical_name, e.id, true, 100
FROM prompts AS p
JOIN entities AS e ON e.canonical_name = 'Rare Pick'
WHERE p.prompt_text = 'Name a recompute sample';

-- Observed rarity off (the default): the blend is written, the tiers follow fame.
DO $$
DECLARE
  rare_blend numeric;
  rare_tier smallint;
  common_tier smallint;
BEGIN
  PERFORM recompute_prompt_answer_rarity(20, false, DATE '2026-12-01');

  SELECT pa.blended_rarity, pa.tier_number INTO rare_blend, rare_tier
  FROM prompt_answers AS pa JOIN entities AS e ON e.id = pa.entity_id
  WHERE e.canonical_name = 'Rare Pick';
  SELECT pa.tier_number INTO common_tier
  FROM prompt_answers AS pa JOIN entities AS e ON e.id = pa.entity_id
  WHERE e.canonical_name = 'Common Pick';

  IF rare_blend IS DISTINCT FROM round(290::numeric / 3, 6) THEN
    RAISE EXCEPTION 'off mode must still record the blend, got %', rare_blend;
  END IF;
  IF rare_tier IS DISTINCT FROM 6 OR common_tier IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'off mode should keep the fame tiers 6 and 1, got % and %', rare_tier, common_tier;
  END IF;
END;
$$;

-- The puzzle for p_today keeps its tiers, even with observed rarity on.
DO $$
DECLARE
  rare_tier smallint;
BEGIN
  PERFORM recompute_prompt_answer_rarity(20, true, DATE '2026-11-23');

  SELECT pa.tier_number INTO rare_tier
  FROM prompt_answers AS pa JOIN entities AS e ON e.id = pa.entity_id
  WHERE e.canonical_name = 'Rare Pick';
  IF rare_tier IS DISTINCT FROM 6 THEN
    RAISE EXCEPTION 'the tiers of the puzzle for today must not change, got %', rare_tier;
  END IF;

  PERFORM recompute_prompt_answer_rarity(20, true, DATE '2026-11-24');

  SELECT pa.tier_number INTO rare_tier
  FROM prompt_answers AS pa JOIN entities AS e ON e.id = pa.entity_id
  WHERE e.canonical_name = 'Rare Pick';
  IF rare_tier IS DISTINCT FROM 5 THEN
    RAISE EXCEPTION 'the next day should follow the blend into tier 5, got %', rare_tier;
  END IF;
END;
$$;

ROLLBACK;
