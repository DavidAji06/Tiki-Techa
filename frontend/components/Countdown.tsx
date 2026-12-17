"use client";

import { useSyncExternalStore } from "react";
import { NextGameweek } from "@/types/league";

function everySecond(onChange: () => void) {
  const timer = setInterval(onChange, 1000);
  return () => clearInterval(timer);
}
const seconds = () => Math.floor(Date.now() / 1000);

/** Time left until the next real Premier League gameweek kicks off. */
export default function Countdown({ next }: { next: NextGameweek }) {
  const now = useSyncExternalStore(everySecond, seconds, () => 0);
  const kickoff = new Date(next.kickoff);
  const left = Math.floor(kickoff.getTime() / 1000) - now;
  const when = kickoff.toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  if (left <= 0) return <p className="font-semibold text-turf">Gameweek {next.gameweek} has kicked off</p>;

  const units = [["days", Math.floor(left / 86400)], ["hrs", Math.floor(left / 3600) % 24], ["min", Math.floor(left / 60) % 60], ["sec", left % 60]] as const;
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <div>
        <p className="font-semibold">Gameweek {next.gameweek} kicks off in</p>
        <p className="text-sm text-dim"><time dateTime={next.kickoff}>{when}</time></p>
      </div>
      <div className={`flex gap-4 font-display font-bold leading-none ${left < 86400 ? "text-turf" : ""}`} aria-hidden="true">
        {units.map(([label, n]) => (
          <span key={label} className="flex min-w-9 flex-col items-center gap-1">
            <span className="overflow-hidden text-4xl"><span key={n} className="digit-in inline-block">{String(n).padStart(2, "0")}</span></span>
            <span className="font-sans text-sm font-normal text-dim">{label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
