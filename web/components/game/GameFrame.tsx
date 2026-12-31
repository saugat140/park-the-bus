import type { ReactNode } from "react";
import { PitchStage } from "./PitchStage";

type GameFrameProps = {
  children: ReactNode;
  as?: "section" | "main";
  variant?: "play" | "home";
  role?: "status" | "alert";
  busy?: boolean;
  // Drawn inside the stage band (the timer pressure, later the clearance).
  stage?: ReactNode;
};

// One column for every game screen (issue #144): the content on top, then an empty
// "stage band" of a fixed size. The pitch is drawn behind both, anchored so its own
// penalty area sits in the band. The figures, ball and pressure of issue #125 will move
// in that band, so they never cross the prompt, the answer field or the buttons, and the
// page does not jump when one screen replaces another.
export function GameFrame({
  children,
  as: Tag = "section",
  variant = "play",
  role,
  busy,
  stage,
}: GameFrameProps) {
  return (
    <div className="relative flex flex-1 flex-col overflow-hidden">
      <div className="relative mx-auto flex w-full max-w-2xl flex-1 flex-col">
        <PitchStage
          variant={variant}
          className="absolute inset-0 h-full w-full text-chalk/20"
        />
        <Tag
          role={role}
          aria-busy={busy}
          className="relative z-10 flex flex-1 flex-col px-5 pt-8 pb-6 sm:px-8 sm:pt-12"
        >
          {children}
        </Tag>
        <div data-stage className="stage-band relative z-10 w-full" aria-hidden="true">
          {stage}
        </div>
      </div>
    </div>
  );
}
