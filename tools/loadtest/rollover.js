// k6 load test for the UTC date change (issue #59).
//
// Every virtual player is a fresh anonymous session that plays one full daily
// set: GET today's puzzle, then start and answer each prompt. Players arrive at
// a constant rate for WINDOW_SECONDS. Started around 00:00 UTC, the window
// covers the moment "today" changes, so the run shows what a midnight rush does.
//
// Run it through tools/loadtest/run-rollover.ps1 (k6 runs in Docker), or directly:
//   docker run --rm -i --network park-the-bus_default -e BASE_URL=http://proxy `
//     -v "${PWD}/tools/loadtest:/scripts:ro" grafana/k6 run /scripts/rollover.js
//
// Settings (environment variables):
//   BASE_URL        proxy address            default http://localhost:8080
//   PLAYERS         players arriving         default 200
//   WINDOW_SECONDS  arrival window           default 60
//   P95_MS          p95 latency budget       default 1000
//
// Local seed only: every prompt is answered by "Alex Common" or "Robin Rare".
import http from "k6/http";
import { check, sleep } from "k6";
import { Counter } from "k6/metrics";
import { uuidv4 } from "https://jslib.k6.io/k6-utils/1.4.0/index.js";

const BASE_URL = __ENV.BASE_URL || "http://localhost:8080";
const PLAYERS = Number(__ENV.PLAYERS || 200);
const WINDOW_SECONDS = Number(__ENV.WINDOW_SECONDS || 60);
const P95_MS = Number(__ENV.P95_MS || 1000);
const ANSWERS = ["Alex Common", "Robin Rare"];

// Counted, not failed, so the report separates them from real errors.
const rateLimited = new Counter("rate_limited");
const answerConflicts = new Counter("answer_conflicts");
const gamesStarted = new Counter("games_started");
const gamesFinished = new Counter("games_finished");

function utcDate(offsetDays) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return d.toISOString().slice(0, 10);
}

// Thresholds on tagged counters make k6 print one line per puzzle date, which
// shows how many players were served the old and the new date.
const today = utcDate(0);
const tomorrow = utcDate(1);

export const options = {
  scenarios: {
    rush: {
      executor: "constant-arrival-rate",
      rate: PLAYERS,
      timeUnit: `${WINDOW_SECONDS}s`,
      duration: `${WINDOW_SECONDS}s`,
      preAllocatedVUs: Math.min(PLAYERS, 200),
      maxVUs: PLAYERS * 2,
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: [`p(95)<${P95_MS}`],
    checks: ["rate>0.99"],
    rate_limited: ["count==0"],
    [`games_started{puzzle_date:${today}}`]: ["count>=0"],
    [`games_started{puzzle_date:${tomorrow}}`]: ["count>=0"],
  },
};

const json = { headers: { "Content-Type": "application/json" } };

export default function () {
  const sessionId = uuidv4();
  const headers = { ...json.headers, "X-Session-Id": sessionId };

  const puzzleRes = http.get(`${BASE_URL}/backend/puzzles/today`, {
    headers: { Accept: "application/json" },
    tags: { name: "GET puzzles/today" },
  });
  if (puzzleRes.status === 429) rateLimited.add(1);
  const puzzleOk = check(puzzleRes, {
    "today: 200": (r) => r.status === 200,
    "today: has prompts": (r) => {
      try {
        return r.json("prompts").length > 0;
      } catch {
        return false;
      }
    },
  });
  if (!puzzleOk) return;

  const puzzle = puzzleRes.json();
  gamesStarted.add(1, { puzzle_date: puzzle.puzzleDate });

  let finished = true;
  for (const prompt of puzzle.prompts) {
    const base = `${BASE_URL}/backend/puzzles/today/prompts/${prompt.promptId}`;

    const start = http.post(base + "/start", JSON.stringify({ sessionId }), {
      headers,
      tags: { name: "POST start" },
    });
    if (start.status === 429) rateLimited.add(1);
    if (!check(start, { "start: 200": (r) => r.status === 200 })) {
      finished = false;
      break;
    }

    sleep(0.2 + Math.random() * 0.3); // a player reading the prompt

    const answer = http.post(
      base + "/answer",
      JSON.stringify({
        sessionId,
        text: ANSWERS[prompt.position % ANSWERS.length],
        disambiguation: null,
      }),
      { headers, tags: { name: "POST answer" } },
    );
    if (answer.status === 429) rateLimited.add(1);
    // A 409 means the answer arrived after the date changed, for a prompt started
    // before it. Reported on its own, not as a failed check.
    if (answer.status === 409) {
      answerConflicts.add(1);
      finished = false;
      break;
    }
    if (
      !check(answer, {
        "answer: 200": (r) => r.status === 200,
        "answer: correct": (r) => {
          try {
            return r.json("outcome") === "correct";
          } catch {
            return false;
          }
        },
      })
    ) {
      finished = false;
      break;
    }
  }
  if (finished) gamesFinished.add(1);
}
