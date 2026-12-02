import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="relative z-10 border-b border-curb/80 bg-asphalt/80 backdrop-blur-sm">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <Link
          href="/"
          className="font-display text-2xl uppercase leading-none tracking-[0.08em] text-ink sm:text-3xl"
        >
          Park the Bus
        </Link>
        <Link
          href="/play"
          className="font-mono text-[0.7rem] uppercase tracking-[0.22em] text-fog transition hover:text-signal"
        >
          Route PTB
          <span className="mx-2 text-route">/</span>
          Play
        </Link>
      </div>
    </header>
  );
}
