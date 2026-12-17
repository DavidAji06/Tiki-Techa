"use client";

import Link from "next/link";
import Crest from "@/components/Crest";
import { AiTag } from "@/components/MatchType";
import { Form, Movement } from "@/components/ui";
import { useSeen } from "@/lib/seen";
import { LeagueRow } from "@/types/league";

const gd = (r: LeagueRow) => r.goalsFor - r.goalsAgainst;
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

const NEARBY = 9;

/** The standings. Managers slide from where they were when this table was last looked at to where they are now. Without `full` it has fewer columns and, on small screens, only the places around mine. `name` tells the tables of different leagues apart. */
export default function LeagueTable({ rows, mySquadId, full = false, name = "table" }: { rows: LeagueRow[]; mySquadId: number; full?: boolean; name?: string }) {
  const first = Math.max(0, Math.min(rows.length - NEARBY, rows.findIndex((r) => r.squadId === mySquadId) - Math.floor(NEARBY / 2)));
  const last = first + NEARBY;
  const { before, version } = useSeen(name, rows.map((r) => ({ id: r.squadId, played: r.played })));
  return (
    <div className="@container overflow-x-auto">
      <table className="data">
        <thead>
          <tr>
            <th className="num !pr-0">#</th><th className="!px-1"><span className="sr-only">Movement today</span></th><th>Manager</th><th className={`num ${full ? "@max-lg:hidden" : ""}`}>Played</th>
            {full && <><th className="num @max-4xl:hidden">Won</th><th className="num @max-4xl:hidden">Drawn</th><th className="num @max-4xl:hidden">Lost</th><th className="num @max-4xl:hidden">For</th><th className="num @max-4xl:hidden">Against</th></>}
            {full && <th className="num">GD</th>}
            <th className="num">Points</th>
            {full && <th className="@max-xl:hidden">Last five</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const mine = r.squadId === mySquadId;
            const was = before?.findIndex((b) => b.id === r.squadId) ?? -1;
            const shift = was < 0 ? 0 : was - i;
            const added = was < 0 ? 0 : Math.max(0, r.played - before![was].played);
            return (
              // the version in the key restarts the animation when the table changes while it's on screen
              <tr key={`${r.squadId}-${version}`} className={`${!full && (i < first || i >= last) ? "max-xl:hidden" : ""} ${mine ? "bg-raised font-bold" : ""} ${shift ? `row-move ${shift > 0 ? "row-up" : "row-down"}` : ""}`}
                style={shift ? { "--shift": shift } as React.CSSProperties : undefined} aria-current={mine || undefined}>
                <td className={`num !pr-0 font-display text-xl font-bold ${mine ? "text-turf" : ""}`}>{i + 1}</td>
                <td className="!px-1"><Movement from={r.previousPosition} to={i + 1} /></td>
                <td className="w-full max-w-0"><span className="flex items-center gap-3"><Crest name={r.username} size={full ? 32 : 26} /><Link href={`/managers/${r.squadId}`} className="truncate hover:text-turf hover:underline">{r.username}</Link>{r.ai && <AiTag />}</span></td>
                <td className={`num text-dim ${full ? "@max-lg:hidden" : ""}`}>{r.played}</td>
                {full && <><td className="num text-dim @max-4xl:hidden">{r.won}</td><td className="num text-dim @max-4xl:hidden">{r.drawn}</td><td className="num text-dim @max-4xl:hidden">{r.lost}</td><td className="num text-dim @max-4xl:hidden">{r.goalsFor}</td><td className="num text-dim @max-4xl:hidden">{r.goalsAgainst}</td></>}
                {full && <td className="num">{signed(gd(r))}</td>}
                <td className="num font-display text-xl font-bold"><span className={added ? "pop-in inline-block" : ""}>{r.points}</span></td>
                {full && <td className="whitespace-nowrap @max-xl:hidden"><Form form={r.form} added={added} /></td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
