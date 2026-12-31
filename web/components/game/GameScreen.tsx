"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  answerPrompt,
  fetchTodayPuzzle,
  startPrompt,
  type AnswerChoice,
  type AnswerPromptResponse,
  type TodayPrompt,
  type TodayPuzzle,
} from "@/lib/api";
import { getOrCreateSessionId } from "@/lib/session";
import type { StopOutcome, StopResult } from "@/lib/share";
import { DidYouMean } from "./DidYouMean";
import { GameFrame } from "./GameFrame";
import { PromptReveal } from "./PromptReveal";
import { PromptTimer } from "./PromptTimer";
import { TimerPressure } from "./TimerPressure";
import { ResultsScreen } from "./ResultsScreen";

// Used until the server says how long the countdown is (Game:PromptDurationSeconds).
const DEFAULT_DURATION_MS = 25_000;

type Phase =
  | { kind: "loading" }
  | { kind: "empty"; message: string }
  | { kind: "error"; message: string }
  | { kind: "ready"; puzzle: TodayPuzzle; index: number }
  | {
      kind: "playing";
      puzzle: TodayPuzzle;
      index: number;
      endsAt: string;
      // The length of the countdown, for the pressure picture.
      durationMs: number;
      draft: string;
      busy: boolean;
      choices: AnswerChoice[] | null;
    }
  | {
      kind: "settled";
      puzzle: TodayPuzzle;
      index: number;
      result: AnswerPromptResponse;
    }
  | { kind: "done"; puzzle: TodayPuzzle; stops: StopResult[] };

function toStopResult(
  prompt: TodayPrompt,
  result: AnswerPromptResponse,
): StopResult {
  const outcome: StopOutcome =
    result.outcome === "timedOut"
      ? "timedOut"
      : result.outcome === "correct"
        ? "correct"
        : "incorrect";
  return {
    position: prompt.position,
    outcome,
    points: result.points,
    tier: result.matchedTier,
  };
}

function promptLabel(prompt: TodayPrompt, total: number): string {
  return `Attack ${prompt.position} of ${total}`;
}

export function GameScreen() {
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const sessionId = useRef<string | null>(null);
  const expireLock = useRef(false);
  const routeStops = useRef<StopResult[]>([]);
  const playingRef = useRef<Extract<Phase, { kind: "playing" }> | null>(null);
  // Length of the current countdown, kept so the pressure picture survives resubmits.
  const durationMs = useRef(DEFAULT_DURATION_MS);
  const loadGeneration = useRef(0);

  useEffect(() => {
    playingRef.current = phase.kind === "playing" ? phase : null;
  }, [phase]);

  const loadPuzzle = useCallback(async () => {
    const generation = ++loadGeneration.current;
    setPhase({ kind: "loading" });
    try {
      sessionId.current = getOrCreateSessionId();
      const puzzle = await fetchTodayPuzzle();
      if (generation !== loadGeneration.current) return;
      if (puzzle.prompts.length === 0) {
        setPhase({
          kind: "empty",
          message: "No questions are scheduled for today. Check back tomorrow.",
        });
        return;
      }
      setPhase({ kind: "ready", puzzle, index: 0 });
    } catch (error) {
      if (generation !== loadGeneration.current) return;
      setPhase({
        kind: "error",
        message:
          error instanceof Error ? error.message : "Could not load today's puzzle.",
      });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadPuzzle();
  }, [loadPuzzle]);

  const beginPrompt = useCallback(async (puzzle: TodayPuzzle, index: number) => {
    const prompt = puzzle.prompts[index];
    const session = sessionId.current ?? getOrCreateSessionId();
    sessionId.current = session;
    expireLock.current = false;
    durationMs.current = DEFAULT_DURATION_MS;
    if (index === 0) routeStops.current = [];
    setPhase({
      kind: "playing",
      puzzle,
      index,
      endsAt: new Date(Date.now() + DEFAULT_DURATION_MS).toISOString(),
      durationMs: DEFAULT_DURATION_MS,
      draft: "",
      busy: true,
      choices: null,
    });
    try {
      const started = await startPrompt(prompt.promptId, session);
      if (started.durationSeconds > 0) durationMs.current = started.durationSeconds * 1000;
      setPhase({
        kind: "playing",
        puzzle,
        index,
        endsAt: started.endsAt,
        durationMs: durationMs.current,
        draft: "",
        busy: false,
        choices: null,
      });
    } catch (error) {
      setPhase({
        kind: "error",
        message: error instanceof Error ? error.message : "Could not start the prompt.",
      });
    }
  }, []);

  const submitAnswer = useCallback(
    async (
      puzzle: TodayPuzzle,
      index: number,
      endsAt: string,
      text: string,
      disambiguation?: string | null,
    ) => {
      const prompt = puzzle.prompts[index];
      const session = sessionId.current ?? getOrCreateSessionId();
      sessionId.current = session;
      setPhase({
        kind: "playing",
        puzzle,
        index,
        endsAt,
        durationMs: durationMs.current,
        draft: text,
        busy: true,
        choices: null,
      });
      try {
        const result = await answerPrompt(
          prompt.promptId,
          session,
          text,
          disambiguation,
        );
        if (result.outcome === "ambiguous" && result.choices && result.choices.length > 0) {
          setPhase({
            kind: "playing",
            puzzle,
            index,
            endsAt,
            durationMs: durationMs.current,
            draft: text,
            busy: false,
            choices: result.choices,
          });
          return;
        }
        const promptMeta = puzzle.prompts[index];
        routeStops.current = [
          ...routeStops.current,
          toStopResult(promptMeta, result),
        ];
        setPhase({ kind: "settled", puzzle, index, result });
      } catch (error) {
        setPhase({
          kind: "error",
          message:
            error instanceof Error ? error.message : "Could not submit the answer.",
        });
      }
    },
    [],
  );

  const onExpire = useCallback(() => {
    const current = playingRef.current;
    if (!current || current.busy || expireLock.current) return;
    expireLock.current = true;
    void submitAnswer(current.puzzle, current.index, current.endsAt, current.draft);
  }, [submitAnswer]);

  if (phase.kind === "loading") {
    return (
      <StatusPanel
        title="Loading today's match"
        body="Getting today's questions…"
        role="status"
      />
    );
  }

  if (phase.kind === "error") {
    return (
      <StatusPanel
        title="No match right now"
        body={phase.message}
        role="alert"
        onRetry={() => void loadPuzzle()}
      />
    );
  }

  if (phase.kind === "empty") {
    return (
      <StatusPanel title="No match right now" body={phase.message} role="status" />
    );
  }

  if (phase.kind === "done") {
    return (
      <ResultsScreen puzzleDate={phase.puzzle.puzzleDate} stops={phase.stops} />
    );
  }

  if (phase.kind === "ready") {
    const prompt = phase.puzzle.prompts[phase.index];
    return (
      <GameFrame>
        <p className="text-sm text-lime font-semibold">
          {promptLabel(prompt, phase.puzzle.prompts.length)}
        </p>
        <h1 className="mt-4 text-4xl text-chalk sm:text-5xl font-extrabold tracking-tight">
          Kick off
        </h1>
        <p className="mt-4 text-dim">
          Type a name before the clock runs out. The clock starts when you kick
          off.
        </p>
        <button
          type="button"
          className="btn btn-primary tap-target mt-8 w-fit"
          onClick={() => void beginPrompt(phase.puzzle, phase.index)}
        >
          Kick off
        </button>
      </GameFrame>
    );
  }

  if (phase.kind === "settled") {
    const prompt = phase.puzzle.prompts[phase.index];
    const hasNext = phase.index + 1 < phase.puzzle.prompts.length;
    return (
      <GameFrame>
        <p className="text-sm text-lime font-semibold">
          {promptLabel(prompt, phase.puzzle.prompts.length)}
        </p>
        <h2 className="mt-4 text-4xl text-chalk font-extrabold tracking-tight">
          {phase.result.outcome === "correct"
            ? "Correct"
            : phase.result.outcome === "timedOut"
              ? "Timed out"
              : "Incorrect"}
        </h2>
        <PromptReveal result={phase.result} />
        <button
          type="button"
          className="btn btn-primary tap-target mt-8 w-fit"
          onClick={() => {
            if (!hasNext) {
              setPhase({
                kind: "done",
                puzzle: phase.puzzle,
                stops: routeStops.current,
              });
              return;
            }
            // No screen in between: the next prompt and its server timer start now.
            void beginPrompt(phase.puzzle, phase.index + 1);
          }}
        >
          {hasNext ? "Next attack" : "Full time"}
        </button>
      </GameFrame>
    );
  }

  const prompt = phase.puzzle.prompts[phase.index];
  return (
    <GameFrame
      busy={phase.busy}
      stage={
        <TimerPressure
          endsAt={phase.endsAt}
          durationMs={phase.durationMs}
          stopped={phase.busy}
        />
      }
    >
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-lime font-semibold">
          {promptLabel(prompt, phase.puzzle.prompts.length)}
        </p>
        <PromptTimer endsAt={phase.endsAt} onExpire={onExpire} />
      </div>
      <h1 className="mt-6 text-3xl leading-tight text-chalk sm:text-4xl font-extrabold tracking-tight">
        {prompt.text}
      </h1>

      {phase.choices ? (
        <DidYouMean
          choices={phase.choices}
          disabled={phase.busy}
          onChoose={(choice) =>
            void submitAnswer(
              phase.puzzle,
              phase.index,
              phase.endsAt,
              phase.draft,
              choice.disambiguation,
            )
          }
        />
      ) : (
        <form
          className="mt-8 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (phase.busy || !phase.draft.trim()) return;
            void submitAnswer(
              phase.puzzle,
              phase.index,
              phase.endsAt,
              phase.draft.trim(),
            );
          }}
        >
          <label className="block">
            <span className="text-sm text-dim font-semibold">
              Your answer
            </span>
            <input
              type="text"
              name="answer"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              disabled={phase.busy}
              value={phase.draft}
              onChange={(event) =>
                setPhase({ ...phase, draft: event.target.value })
              }
              className="mt-2 w-full border border-rule bg-raised px-4 py-3 text-lg text-chalk outline-none transition focus:border-lime"
              placeholder="Type a name"
            />
          </label>
          <button
            type="submit"
            disabled={phase.busy || !phase.draft.trim()}
            className="btn btn-primary tap-target disabled:cursor-not-allowed disabled:opacity-40"
          >
            Submit
          </button>
        </form>
      )}
    </GameFrame>
  );
}

function StatusPanel({
  title,
  body,
  role,
  onRetry,
}: {
  title: string;
  body: string;
  role: "status" | "alert";
  onRetry?: () => void;
}) {
  return (
    <GameFrame role={role}>
      <h1 className="text-4xl text-chalk font-extrabold tracking-tight">
        {title}
      </h1>
      <p className="mt-4 text-dim">{body}</p>
      {onRetry ? (
        <button
          type="button"
          className="btn btn-primary tap-target mt-8 w-fit"
          onClick={onRetry}
        >
          Retry
        </button>
      ) : null}
    </GameFrame>
  );
}
