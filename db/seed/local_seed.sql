-- Local development seed for Docker Compose. Issue #87.
-- Fake players and prompts, not game content. Never load this in
-- staging or production.
-- Apply after 001_schema.sql, 004_tier_assignment.sql, 005_rarity_recompute.sql
-- on an empty database.

INSERT INTO entities (kind, canonical_name, disambiguation) VALUES
  ('player', 'Alex Common', 'sample player'),
  ('player', 'Robin Rare', 'sample player');

INSERT INTO entity_aliases (entity_id, alias)
SELECT id, canonical_name FROM entities;

INSERT INTO prompts (prompt_text, answer_kind, difficulty, status, source_notes)
SELECT format('Sample prompt %s: type Alex Common or Robin Rare', n),
       'player', 1, 'reviewed', 'Local development seed'
FROM generate_series(1, 6) AS n;

-- Fame 5 is the common answer, fame 1 the rare one.
INSERT INTO prompt_answers (prompt_id, entity_id, fame)
SELECT p.id, e.id, CASE e.canonical_name WHEN 'Alex Common' THEN 5 ELSE 1 END
FROM prompts AS p
CROSS JOIN entities AS e;

SELECT assign_prompt_answer_tiers();

-- The same six prompts every day for a year, starting on the current UTC date.
INSERT INTO daily_puzzles (puzzle_date)
SELECT (now() AT TIME ZONE 'utc')::date + d
FROM generate_series(0, 365) AS d;

INSERT INTO daily_puzzle_prompts (puzzle_date, position, prompt_id)
SELECT puzzle.puzzle_date,
       row_number() OVER (PARTITION BY puzzle.puzzle_date ORDER BY p.id),
       p.id
FROM daily_puzzles AS puzzle
CROSS JOIN prompts AS p;
