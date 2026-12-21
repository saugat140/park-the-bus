export type TodayPrompt = {
  position: number;
  promptId: number;
  text: string;
};

export type TodayPuzzle = {
  puzzleDate: string;
  prompts: TodayPrompt[];
};

export type StartPromptResponse = {
  startedAt: string;
  endsAt: string;
  durationSeconds: number;
};

export type AnswerChoice = {
  name: string;
  disambiguation: string | null;
};

export type RevealedAnswer = {
  name: string;
  disambiguation: string | null;
  points: number;
  tier: string | null;
  sharePercent: number | null;
};

export type AnswerPromptResponse = {
  outcome: "correct" | "incorrect" | "timedOut" | "ambiguous";
  points: number;
  matched: AnswerChoice | null;
  matchedTier: string | null;
  matchedSharePercent: number | null;
  choices: AnswerChoice[] | null;
  answers: RevealedAnswer[] | null;
  // Correct answers so far for this prompt today; every percentage is out of this.
  sampleSize: number;
};

const jsonHeaders = {
  Accept: "application/json",
  "Content-Type": "application/json",
};

async function readError(response: Response): Promise<string> {
  const raw = await response.text();
  return raw || response.statusText || `HTTP ${response.status}`;
}

export async function fetchTodayPuzzle(): Promise<TodayPuzzle> {
  const response = await fetch("/backend/puzzles/today", {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(await readError(response));
  return response.json() as Promise<TodayPuzzle>;
}

export async function startPrompt(
  promptId: number,
  sessionId: string,
): Promise<StartPromptResponse> {
  const response = await fetch(`/backend/puzzles/today/prompts/${promptId}/start`, {
    method: "POST",
    headers: { ...jsonHeaders, "X-Session-Id": sessionId },
    body: JSON.stringify({ sessionId }),
  });
  if (!response.ok) throw new Error(await readError(response));
  return response.json() as Promise<StartPromptResponse>;
}

export async function answerPrompt(
  promptId: number,
  sessionId: string,
  text: string,
  disambiguation?: string | null,
): Promise<AnswerPromptResponse> {
  const response = await fetch(`/backend/puzzles/today/prompts/${promptId}/answer`, {
    method: "POST",
    headers: { ...jsonHeaders, "X-Session-Id": sessionId },
    body: JSON.stringify({
      sessionId,
      text,
      disambiguation: disambiguation ?? null,
    }),
  });
  if (!response.ok) throw new Error(await readError(response));
  return response.json() as Promise<AnswerPromptResponse>;
}
