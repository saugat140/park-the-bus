// The chalk pitch behind the game screens (issue #144). Decorative only: it takes no
// input and is hidden from screen readers. The lines are drawn once, with a fixed seed,
// as slightly wobbly paths, so the hand-chalked look costs nothing while the page runs
// (no SVG filters). The viewBox is 375 x 700 and anchored to the bottom, so the own
// penalty area, where the ball sits, always lines up with the stage band underneath.

type Point = [number, number];

function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function wobble(points: Point[], rnd: () => number, amp: number, close = false): string {
  const moved = points.map(
    ([x, y]) => [x + (rnd() - 0.5) * amp * 2, y + (rnd() - 0.5) * amp * 2] as Point,
  );
  const d = moved
    .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(" ");
  return close ? `${d} Z` : d;
}

function line(a: Point, b: Point, steps = 6): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => [
    a[0] + ((b[0] - a[0]) * i) / steps,
    a[1] + ((b[1] - a[1]) * i) / steps,
  ]);
}

function rect(x: number, y: number, w: number, h: number): Point[] {
  return [
    ...line([x, y], [x + w, y], 8),
    ...line([x + w, y], [x + w, y + h], 14),
    ...line([x + w, y + h], [x, y + h], 8),
    ...line([x, y + h], [x, y], 14),
  ];
}

function circle(cx: number, cy: number, r: number, n = 40): Point[] {
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    return [cx + Math.cos(t) * r, cy + Math.sin(t) * r] as Point;
  });
}

// Built once when the module loads. The same seed always gives the same drawing.
export function buildPitchPaths(): { lines: string[]; pass: string } {
  const rnd = seeded(144);
  const lines = [
    wobble(rect(16, 16, 343, 668), rnd, 0.9),
    wobble(line([16, 350], [359, 350], 16), rnd, 0.8),
    wobble(circle(187.5, 350, 58), rnd, 0.9, true),
    wobble(rect(92, 540, 191, 144), rnd, 0.9),
    wobble(rect(140, 620, 95, 64), rnd, 0.9),
    wobble(rect(92, 16, 191, 144), rnd, 0.9),
    wobble(rect(140, 16, 95, 64), rnd, 0.9),
  ];
  const pass = wobble(
    Array.from({ length: 24 }, (_, i) => {
      const t = i / 23;
      const x = 70 + (300 - 70) * t;
      const y = 640 - Math.sin(t * Math.PI) * 120 - t * 40;
      return [x, y] as Point;
    }),
    rnd,
    1,
  );
  return { lines, pass };
}

const PATHS = buildPitchPaths();

type PitchStageProps = {
  // "play" is the pitch alone. "home" adds a chalked pass line that draws itself.
  variant?: "play" | "home";
  className?: string;
};

export function PitchStage({ variant = "play", className = "" }: PitchStageProps) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      data-variant={variant}
      className={`pointer-events-none ${className}`}
      viewBox="0 0 375 700"
      preserveAspectRatio="xMidYMax slice"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS.lines.map((d) => (
        <path key={d} d={d} vectorEffect="non-scaling-stroke" />
      ))}
      {variant === "home" ? (
        <g className="text-lime">
          <path
            className="pass-line"
            d={PATHS.pass}
            pathLength={1}
            strokeWidth={3.5}
            vectorEffect="non-scaling-stroke"
          />
          <path d="M60 631 l20 20 M80 631 l-20 20" strokeWidth={3} vectorEffect="non-scaling-stroke" />
          <circle cx="300" cy="590" r="11" strokeWidth={3} vectorEffect="non-scaling-stroke" />
        </g>
      ) : null}
    </svg>
  );
}
