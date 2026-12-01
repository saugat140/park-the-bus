import { RouteMap } from "@/components/RouteMap";

export default function Home() {
  return (
    <main className="relative flex flex-1 flex-col overflow-hidden">
      <RouteMap />
      <section className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-5 py-16 sm:px-8 sm:py-24">
        <p className="rise-in font-mono text-xs uppercase tracking-[0.28em] text-signal">
          Stop 00 · Boarding
        </p>
        <h1 className="rise-in-delay mt-4 max-w-xl font-display text-6xl uppercase leading-[0.92] tracking-[0.04em] text-ink sm:text-7xl md:text-8xl">
          Park the Bus
        </h1>
        <p className="rise-in-later mt-6 max-w-md text-lg leading-relaxed text-fog sm:text-xl">
          Daily soccer trivia. Same prompts for everyone. A rarer correct answer
          scores more.
        </p>
        <div className="rise-in-later mt-10 flex flex-wrap items-center gap-4">
          <span className="stop-pulse inline-flex h-3 w-3 rounded-full bg-signal" />
          <p className="font-mono text-sm uppercase tracking-[0.18em] text-ticket">
            Today&apos;s route opens with the game screen
          </p>
        </div>
      </section>
    </main>
  );
}
