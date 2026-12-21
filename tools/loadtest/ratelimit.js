// k6 check of the play rate limit across API copies (issue #96, input to #94).
//
// One session sends start requests faster than the limit (Game:PlayPermitLimit,
// 60 per 60 s per ip:session) for less than one window, and the run counts how many
// are accepted. With one API copy about 60 are accepted. With N copies behind the
// proxy each copy counts on its own, so about 60 x N are accepted.
//
//   docker compose up --build -d                    # two copies
//   docker compose up -d --scale api=1              # one copy
//   docker run --rm -i --network park-the-bus_default -e BASE_URL=http://proxy `
//     -v "${PWD}/tools/loadtest:/scripts:ro" grafana/k6 run /scripts/ratelimit.js
//
// Edge mode (issue #94): EVERY_NEW_SESSION=1 gives each request its own session id, so the
// API's per-session limit never applies and only the proxy's per-IP limit
// (EDGE_RATE_PER_MINUTE, EDGE_BURST in docker-compose.yml) is measured. About
// burst + rate x seconds are accepted, whatever the number of API copies. Use
// PER_MINUTE above the edge rate, for example 1200.
//
// Settings: BASE_URL (default http://localhost:8080), SECONDS (default 50, keep it
// under the 60 s window), PER_MINUTE (default 300), EVERY_NEW_SESSION (default off).
// Local seed only. Run it again for a fresh window; the counters live in the API.
import http from "k6/http";
import { Counter } from "k6/metrics";
import { uuidv4 } from "https://jslib.k6.io/k6-utils/1.4.0/index.js";

const BASE_URL = __ENV.BASE_URL || "http://localhost:8080";
const SECONDS = Number(__ENV.SECONDS || 50);
const PER_MINUTE = Number(__ENV.PER_MINUTE || 300);
const EVERY_NEW_SESSION = __ENV.EVERY_NEW_SESSION === "1";

const accepted = new Counter("accepted");
const rejected = new Counter("rejected");
const other = new Counter("other_status");

export const options = {
  scenarios: {
    one_session: {
      executor: "constant-arrival-rate",
      rate: PER_MINUTE,
      timeUnit: "60s",
      duration: `${SECONDS}s`,
      preAllocatedVUs: 20,
      maxVUs: 50,
    },
  },
};

export function setup() {
  const res = http.get(`${BASE_URL}/backend/puzzles/today`, {
    headers: { Accept: "application/json" },
  });
  return { promptId: res.json("prompts")[0].promptId, sessionId: uuidv4() };
}

export default function (data) {
  const sessionId = EVERY_NEW_SESSION ? uuidv4() : data.sessionId;
  const res = http.post(
    `${BASE_URL}/backend/puzzles/today/prompts/${data.promptId}/start`,
    JSON.stringify({ sessionId }),
    { headers: { "Content-Type": "application/json", "X-Session-Id": sessionId } },
  );
  if (res.status === 200) accepted.add(1);
  else if (res.status === 429) rejected.add(1);
  else other.add(1);
}
