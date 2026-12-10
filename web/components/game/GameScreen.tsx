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
import { PromptReveal } from "./PromptReveal";
import { PromptTimer } from "./PromptTimer";
import { ResultsScreen } from "./ResultsScreen";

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
  return `Stop ${String(prompt.position).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
}

export function GameScreen() {
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const sessionId = useRef<string | null>(null);
  const expireLock = useRef(false);
  const routeStops = useRef<StopResult[]>([]);
  const playingRef = useRef<Extract<Phase, { kind: "playing" }> | null>(null);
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
          message: "No reviewed prompts are scheduled for today.",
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
    if (index === 0) routeStops.current = [];
    setPhase({
      kind: "playing",
      puzzle,
      index,
      endsAt: new Date(Date.now() + 25_000).toISOString(),
      draft: "",
      busy: true,
      choices: null,
    });
    try {
      const started = await startPrompt(prompt.promptId, session);
      setPhase({
        kind: "playing",
        puzzle,
        index,
        endsAt: started.endsAt,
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
        title="Loading route"
        body="Fetching today's stops…"
        role="status"
      />
    );
  }

  if (phase.kind === "error") {
    return (
      <StatusPanel
        title="Route closed"
        body={phase.message}
        role="alert"
        onRetry={() => void loadPuzzle()}
      />
    );
  }

  if (phase.kind === "empty") {
    return (
      <StatusPanel title="Route closed" body={phase.message} role="status" />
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
      <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-5 py-12 sm:px-8">
        <p className="font-mono text-xs uppercase tracking-[0.28em] text-signal">
          {promptLabel(prompt, phase.puzzle.prompts.length)}
        </p>
        <h1 className="mt-4 font-display text-4xl uppercase tracking-[0.04em] text-ink sm:text-5xl">
          Board the next stop
        </h1>
        <p className="mt-4 text-fog">
          Free text only. No autocomplete. The timer starts on the server when you
          begin.
        </p>
        <button
          type="button"
          className="tap-target mt-8 inline-flex w-fit items-center bg-route px-5 py-3 font-mono text-sm uppercase tracking-[0.18em] text-asphalt transition hover:bg-signal"
          onClick={() => void beginPrompt(phase.puzzle, phase.index)}
        >
          Start stop
        </button>
      </section>
    );
  }

  if (phase.kind === "settled") {
    const prompt = phase.puzzle.prompts[phase.index];
    const hasNext = phase.index + 1 < phase.puzzle.prompts.length;
    return (
      <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-5 py-12 sm:px-8">
        <p className="font-mono text-xs uppercase tracking-[0.28em] text-signal">
          {promptLabel(prompt, phase.puzzle.prompts.length)}
        </p>
        <h2 className="mt-4 font-display text-4xl uppercase tracking-[0.04em] text-ink">
          {phase.result.outcome === "correct"
            ? "Correct"
            : phase.result.outcome === "timedOut"
              ? "Timed out"
              : "Incorrect"}
        </h2>
        <PromptReveal result={phase.result} />
        <button
          type="button"
          className="tap-target mt-8 inline-flex w-fit items-center bg-route px-5 py-3 font-mono text-sm uppercase tracking-[0.18em] text-asphalt transition hover:bg-signal"
          onClick={() => {
            if (!hasNext) {
              setPhase({
                kind: "done",
                puzzle: phase.puzzle,
                stops: routeStops.current,
              });
              return;
            }
            setPhase({
              kind: "ready",
              puzzle: phase.puzzle,
              index: phase.index + 1,
            });
          }}
        >
          {hasNext ? "Next stop" : "Finish route"}
        </button>
      </section>
    );
  }

  const prompt = phase.puzzle.prompts[phase.index];
  return (
    <section
      className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-5 py-12 sm:px-8"
      aria-busy={phase.busy}
    >
      <div className="flex items-center justify-between gap-4">
        <p className="font-mono text-xs uppercase tracking-[0.28em] text-signal">
          {promptLabel(prompt, phase.puzzle.prompts.length)}
        </p>
        <PromptTimer endsAt={phase.endsAt} onExpire={onExpire} />
      </div>
      <h1 className="mt-6 font-display text-3xl uppercase leading-tight tracking-[0.04em] text-ink sm:text-4xl">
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
            <span className="font-mono text-xs uppercase tracking-[0.22em] text-fog">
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
              className="mt-2 w-full border border-curb bg-lane px-4 py-3 text-lg text-ink outline-none transition focus:border-route"
              placeholder="Type a name"
            />
          </label>
          <button
            type="submit"
            disabled={phase.busy || !phase.draft.trim()}
            className="tap-target inline-flex items-center bg-route px-5 py-3 font-mono text-sm uppercase tracking-[0.18em] text-asphalt transition hover:bg-signal disabled:cursor-not-allowed disabled:opacity-40"
          >
            Submit
          </button>
        </form>
      )}
    </section>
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
    <section
      role={role}
      className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-5 py-12 sm:px-8"
    >
      <h1 className="font-display text-4xl uppercase tracking-[0.04em] text-ink">
        {title}
      </h1>
      <p className="mt-4 text-fog">{body}</p>
      {onRetry ? (
        <button
          type="button"
          className="tap-target mt-8 inline-flex w-fit items-center bg-route px-5 py-3 font-mono text-sm uppercase tracking-[0.18em] text-asphalt transition hover:bg-signal"
          onClick={onRetry}
        >
          Retry
        </button>
      ) : null}
    </section>
  );
}
