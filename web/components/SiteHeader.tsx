import Link from "next/link";
import { PRODUCT_NAME } from "@/lib/site";

export function SiteHeader() {
  return (
    <header className="relative z-10 border-b border-curb/80 bg-asphalt/80 backdrop-blur-sm">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <Link
          href="/"
          className="font-display text-2xl uppercase leading-none tracking-[0.08em] text-ink sm:text-3xl"
        >
          {PRODUCT_NAME}
        </Link>
        <nav
          aria-label="Primary"
          className="flex flex-wrap items-center gap-x-5 gap-y-2"
        >
          <Link
            href="/how-to-play"
            className="font-mono text-[0.7rem] uppercase tracking-[0.22em] text-ticket transition hover:text-signal"
          >
            How to play
          </Link>
          <Link
            href="/faq"
            className="font-mono text-[0.7rem] uppercase tracking-[0.22em] text-ticket transition hover:text-signal"
          >
            FAQ
          </Link>
          <Link
            href="/play"
            className="font-mono text-[0.7rem] uppercase tracking-[0.22em] text-ticket transition hover:text-signal"
          >
            Play
          </Link>
        </nav>
      </div>
    </header>
  );
}
