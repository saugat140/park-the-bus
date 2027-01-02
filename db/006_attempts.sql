-- One row per judged guess. Issue #156, ADR 0009.
-- Apply after db/005_rarity_recompute.sql. Safe to run again.
--
-- submissions stays the one scored result per session and prompt. attempts
-- keeps every guess that was judged, so a guess that did not end the prompt
-- is not lost, and a later re-score (#58) can look at the earlier guesses.
-- "Did you mean" answers and blank input are not judged guesses and have no row.
--
--   psql -d park_the_bus -v ON_ERROR_STOP=1 -f db/006_attempts.sql

CREATE TABLE IF NOT EXISTS attempts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  puzzle_date date NOT NULL,
  prompt_id bigint NOT NULL,
  session_id uuid NOT NULL,
  attempt_number smallint NOT NULL CHECK (attempt_number >= 1),
  raw_input text NOT NULL,
  -- The same text the matcher compares, so a repeated guess is found by equality.
  normalized_input text GENERATED ALWAYS AS (normalize_answer(raw_input)) STORED,
  matched_entity_id bigint REFERENCES entities (id),
  correct boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (puzzle_date, prompt_id, session_id, attempt_number),
  FOREIGN KEY (puzzle_date, prompt_id)
    REFERENCES daily_puzzle_prompts (puzzle_date, prompt_id)
);

COMMENT ON TABLE attempts IS
  'Issue #156. One row per judged guess for a session and prompt. submissions holds the one scored result.';
