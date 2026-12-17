import { averagePoints } from "@/lib/form";
import { PlayerGameweek } from "@/types/player";

const describe = (w: PlayerGameweek) =>
  w.minutes === 0 ? "Didn't play" : [`${w.minutes} min`, w.goals && `${w.goals} ${w.goals === 1 ? "goal" : "goals"}`, w.assists && `${w.assists} ${w.assists === 1 ? "assist" : "assists"}`].filter(Boolean).join(", ");

/** A player's points in his last few real gameweeks. Hover or focus a bar for the details behind it. */
export default function FormChart({ weeks }: { weeks: PlayerGameweek[] }) {
  const top = Math.max(10, ...weeks.map((w) => w.points));
  return (
    <div>
      <div className="flex items-baseline justify-between"><h3 className="text-xl">Recent points</h3><span className="text-sm text-dim">{averagePoints(weeks).toFixed(1)} a week</span></div>
      <ol className="mt-2 flex gap-1.5">
        {weeks.map((w, i) => (
          <li key={w.gameweek} tabIndex={0} className="group relative flex-1 rounded-md text-center text-sm hover:bg-raised">
            <span className="sr-only">Gameweek {w.gameweek}: {w.points} points. {describe(w)}</span>
            <span aria-hidden="true">
              <span className="flex h-24 flex-col justify-end">
                <span className={w.minutes ? "font-bold" : "text-dim"}>{w.minutes ? w.points : "–"}</span>
                <span className="bar mx-auto w-5 rounded-t bg-turf" style={{ height: `${(Math.max(0, w.points) / top) * 70}%`, animationDelay: `${i * 50}ms` }} />
              </span>
              <span className="block border-t border-chalk pt-1 text-dim">GW{w.gameweek}</span>
              <span className={`pointer-events-none absolute bottom-full z-20 mb-1 hidden whitespace-nowrap rounded-md border border-line bg-ground px-2 py-1 group-hover:block group-focus:block ${i < 2 ? "left-0" : i > 2 ? "right-0" : "left-1/2 -translate-x-1/2"}`}>{describe(w)}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
