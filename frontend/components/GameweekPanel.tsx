"use client";

import Link from "next/link";
import { useState } from "react";
import Crest from "@/components/Crest";
import { AiTag, PlanPicker, TypeTag } from "@/components/MatchType";
import { OutcomeMark } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { Club, useClub } from "@/context/ClubContext";
import { apiUrl } from "@/lib/api";
import { MATCH_TYPES, deadlineText, fixtureResult, kickOffText } from "@/lib/matchTypes";
import { ordinal } from "@/lib/positions";
import { League, LeagueFixture, LeagueRow } from "@/types/league";

/** The gameweek that isn't finished yet: both of its matches, their deadline and my game plans. */
export default function GameweekPanel({ club, league }: { club: Club; league: League }) {
  const open = league.fixtures.find((f) => !f.match);
  if (!open) return null;
  const pair = league.fixtures.filter((f) => f.gameweek === open.gameweek);
  const before = open.gameweek === league.season.firstGameweek && !open.locked;
  return (
    <section className="panel overflow-hidden" aria-label={`Gameweek ${open.gameweek}`}>
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3 p-5 sm:px-7">
        <div>
          <h1 className="!font-extrabold">Gameweek {open.gameweek}</h1>
          <p className="mt-2 max-w-[60ch] text-dim">
            {open.locked ? "Both teams are locked in. Changes you make now count from the next gameweek."
              : <>{before && `Season ${league.season.number} starts here. `}Set your XI, captain and game plans by <time dateTime={open.deadline ?? undefined} className="font-semibold text-ink">{open.deadline ? deadlineText(open.deadline) : "the first kick-off"}</time>. The matches play themselves.</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2"><DemoSkip /><Link href="/squad" className="btn">Set my XI</Link></div>
      </header>
      <div className="grid border-t border-line md:grid-cols-2">
        {pair.map((f, i) => <MatchCard key={f.id} fixture={f} club={club} table={league.table} className={i ? "border-line max-md:border-t md:border-l" : ""} />)}
      </div>
    </section>
  );
}

/** One league match: the opponent and my game plan, or the result. */
export function MatchCard({ fixture: f, club, table, className = "" }: { fixture: LeagueFixture; club: Club; table: LeagueRow[]; className?: string }) {
  const place = table.findIndex((r) => r.squadId === f.opponentSquadId) + 1;
  const started = table.some((r) => r.played);
  const result = fixtureResult(f, club.squad.id);
  return (
    <article data-kind={f.type} className={`kind-card flex min-w-0 flex-col gap-5 p-5 sm:p-7 ${className}`}>
      <div>
        <TypeTag type={f.type} large />
        <p className="mt-1 font-semibold">{MATCH_TYPES[f.type].rule}</p>
      </div>
      <div className="flex min-w-0 items-center gap-4">
        <Crest name={f.opponentUsername} size={72} />
        <div className="min-w-0">
          <h2 className="truncate pb-1 !text-3xl !font-extrabold">{f.opponentUsername}</h2>
          <p className="flex items-center gap-2 text-dim">{f.home ? "At home" : "Away"}{started && place > 0 && `, they're ${ordinal(place)}`}{f.opponentAi && <AiTag />}</p>
        </div>
      </div>
      {result ? (
        <div className="mt-auto flex items-center gap-4">
          <OutcomeMark outcome={result.outcome} /><span className="font-display text-4xl font-extrabold">{result.scored}&ndash;{result.conceded}</span>
          {result.mine && <Link href={`/matches/${f.match!.id}`} className="btn btn-quiet ml-auto">Watch it</Link>}
        </div>
      ) : (
        <div className="mt-auto grid gap-4">
          <PlanPicker fixture={f} />
          <div className="flex flex-wrap items-center justify-between gap-3"><p className="min-w-0 flex-1 basis-40 text-sm text-dim">{kickOffText(f)}</p><Link href={`/fixtures/${f.id}`} className="btn btn-quiet">See the match-up</Link></div>
        </div>
      )}
    </article>
  );
}

/** Nothing happens by itself in the demo, so visitors move its clock on. A league that plays every evening has a clock of its own, and so has the play-off. */
export function DemoSkip({ eveningLeague, to }: { eveningLeague?: number; to?: "end" | "playoff" }) {
  const { demo, authFetch } = useAuth();
  const { reload } = useClub();
  const [busy, setBusy] = useState(false);
  if (!demo) return null;
  return <button className="btn btn-quiet" disabled={busy} onClick={async () => { setBusy(true); await authFetch(apiUrl(`/api/demo/skip${eveningLeague ? `?league=${eveningLeague}` : to ? `?to=${to}` : ""}`), { method: "POST" }); await reload(); setBusy(false); }}>{to === "end" ? "Skip to the end of the season" : "Skip ahead"}</button>;
}
