import Link from "next/link";
import { COLOURS, Colours } from "@/lib/colours";

/** Switches between the colour league, the sides against each other, and the leagues joined with a code. */
export default function LeagueTabs({ current, colours }: { current: "colours" | "rivalry" | "private"; colours: Colours | null | undefined }) {
  const tab = (active: boolean) => `flex min-h-11 shrink-0 items-center whitespace-nowrap border-b-[3px] px-1 font-display text-xl font-bold sm:text-2xl ${active ? "border-turf" : "border-transparent text-dim hover:text-ink"}`;
  return (
    <nav className="mb-6 flex gap-5 overflow-x-auto border-b border-line sm:gap-7" aria-label="Leagues">
      <Link href="/league" aria-current={current === "colours" ? "page" : undefined} className={tab(current === "colours")}>{colours ? COLOURS[colours].league : "Colour league"}</Link>
      <Link href="/rivalry" aria-current={current === "rivalry" ? "page" : undefined} className={tab(current === "rivalry")}>Rivalry</Link>
      <Link href="/leagues" aria-current={current === "private" ? "page" : undefined} className={tab(current === "private")}>Private leagues</Link>
    </nav>
  );
}
