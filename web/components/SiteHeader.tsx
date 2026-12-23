import Link from "next/link";
import { PRODUCT_NAME } from "@/lib/site";

export function SiteHeader() {
  return (
    <header className="relative z-10 border-b border-rule/80 bg-board/80 backdrop-blur-sm">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <Link
          href="/"
          className="text-2xl leading-none text-chalk sm:text-3xl font-extrabold tracking-tight"
        >
          {PRODUCT_NAME}
        </Link>
        <nav
          aria-label="Primary"
          className="flex flex-wrap items-center gap-x-5 gap-y-2"
        >
          <Link
            href="/how-to-play"
            className="text-sm text-chalk transition hover:text-lime font-semibold"
          >
            How to play
          </Link>
          <Link
            href="/faq"
            className="text-sm text-chalk transition hover:text-lime font-semibold"
          >
            FAQ
          </Link>
          <Link
            href="/play"
            className="text-sm text-chalk transition hover:text-lime font-semibold"
          >
            Play
          </Link>
        </nav>
      </div>
    </header>
  );
}
