-- Smoke test for db/006_attempts.sql. Issue #156.
-- Apply 001 and 006 first (004 and 005 are not needed). Rolls back.
--
--   psql -d park_the_bus -v ON_ERROR_STOP=1 -f db/006_attempts_test.sql

BEGIN;

INSERT INTO prompts (prompt_text, answer_kind, difficulty, status)
VALUES ('Name an attempts sample', 'player', 2, 'reviewed');

INSERT INTO daily_puzzles (puzzle_date) VALUES (DATE '2026-11-23');

INSERT INTO daily_puzzle_prompts (puzzle_date, position, prompt_id)
SELECT DATE '2026-11-23', 1, id FROM prompts WHERE prompt_text = 'Name an attempts sample';

INSERT INTO attempts (puzzle_date, prompt_id, session_id, attempt_number, raw_input, correct)
SELECT DATE '2026-11-23', p.id, '00000000-0000-0000-0000-000000000001', 1, '  N''Golo  Kanté! ', false
FROM prompts AS p WHERE p.prompt_text = 'Name an attempts sample';

-- The normalized text is generated with the same function the matcher uses.
DO $$
DECLARE
  stored text;
BEGIN
  SELECT normalized_input INTO stored FROM attempts;
  IF stored IS DISTINCT FROM normalize_answer('  N''Golo  Kanté! ') THEN
    RAISE EXCEPTION 'normalized_input should equal normalize_answer, got %', stored;
  END IF;
END;
$$;

-- The same attempt number for one session and prompt cannot be stored twice.
DO $$
BEGIN
  INSERT INTO attempts (puzzle_date, prompt_id, session_id, attempt_number, raw_input, correct)
  SELECT DATE '2026-11-23', p.id, '00000000-0000-0000-0000-000000000001', 1, 'again', false
  FROM prompts AS p WHERE p.prompt_text = 'Name an attempts sample';
  RAISE EXCEPTION 'a duplicate attempt number should have been rejected';
EXCEPTION
  WHEN unique_violation THEN NULL;
END;
$$;

-- A second attempt number for the same session is fine.
INSERT INTO attempts (puzzle_date, prompt_id, session_id, attempt_number, raw_input, correct)
SELECT DATE '2026-11-23', p.id, '00000000-0000-0000-0000-000000000001', 2, 'second', false
FROM prompts AS p WHERE p.prompt_text = 'Name an attempts sample';

-- An attempt must belong to a prompt in that day's puzzle.
DO $$
BEGIN
  INSERT INTO attempts (puzzle_date, prompt_id, session_id, attempt_number, raw_input, correct)
  SELECT DATE '2026-11-24', p.id, '00000000-0000-0000-0000-000000000001', 1, 'wrong day', false
  FROM prompts AS p WHERE p.prompt_text = 'Name an attempts sample';
  RAISE EXCEPTION 'an attempt for a prompt not in that puzzle should have been rejected';
EXCEPTION
  WHEN foreign_key_violation THEN NULL;
END;
$$;

-- Attempt numbers start at 1.
DO $$
BEGIN
  INSERT INTO attempts (puzzle_date, prompt_id, session_id, attempt_number, raw_input, correct)
  SELECT DATE '2026-11-23', p.id, '00000000-0000-0000-0000-000000000002', 0, 'zero', false
  FROM prompts AS p WHERE p.prompt_text = 'Name an attempts sample';
  RAISE EXCEPTION 'attempt number 0 should have been rejected';
EXCEPTION
  WHEN check_violation THEN NULL;
END;
$$;

ROLLBACK;
