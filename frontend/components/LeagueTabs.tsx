import Link from "next/link";
import { COLOURS, Colours } from "@/lib/colours";

/** Switches between the colour league and the leagues joined with a code. */
export default function LeagueTabs({ current, colours }: { current: "colours" | "private"; colours: Colours | null | undefined }) {
  const tab = (active: boolean) => `flex min-h-11 items-center border-b-[3px] px-1 font-display text-2xl font-bold ${active ? "border-turf" : "border-transparent text-dim hover:text-ink"}`;
  return (
    <nav className="mb-6 flex gap-7 border-b border-line" aria-label="Leagues">
      <Link href="/league" aria-current={current === "colours" ? "page" : undefined} className={tab(current === "colours")}>{colours ? COLOURS[colours].league : "Colour league"}</Link>
      <Link href="/leagues" aria-current={current === "private" ? "page" : undefined} className={tab(current === "private")}>Private leagues</Link>
    </nav>
  );
}
