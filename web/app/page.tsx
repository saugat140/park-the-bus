import Link from "next/link";
import { GameFrame } from "@/components/game/GameFrame";
import { PRODUCT_NAME } from "@/lib/site";

export default function Home() {
  return (
    <GameFrame as="main" variant="home">
      <p className="rise-in text-base font-semibold text-lime">
        Daily football trivia
      </p>
      <h1 className="rise-in-delay mt-3 max-w-xl text-6xl leading-[0.95] font-extrabold tracking-tight text-chalk sm:text-7xl">
        {PRODUCT_NAME}
      </h1>
      <p className="rise-in-later mt-5 max-w-md text-lg leading-relaxed text-chalk sm:text-xl">
        Daily soccer trivia. Same prompts for everyone. A rarer correct answer
        scores more.
      </p>
      <div className="rise-in-later mt-8 flex flex-wrap gap-4">
        <Link href="/play" className="btn btn-primary tap-target">
          Play today&apos;s match
        </Link>
        <Link href="/how-to-play" className="btn btn-secondary tap-target">
          How to play
        </Link>
      </div>
    </GameFrame>
  );
}
