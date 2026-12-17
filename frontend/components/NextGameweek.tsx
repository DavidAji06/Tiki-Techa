import { NextGameweek as Gameweek } from "@/types/league";

/** The day the next real Premier League gameweek starts. */
export default function NextGameweek({ next }: { next: Gameweek }) {
  const day = new Date(next.kickoff).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  return <p><span className="text-dim">Next gameweek:</span> <time dateTime={next.kickoff} className="font-semibold">{day}</time></p>;
}
