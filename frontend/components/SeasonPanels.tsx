"use client";

import Link from "next/link";
import { useState } from "react";
import { MatchCard } from "@/components/GameweekPanel";
import Icon from "@/components/Icon";
import { useAuth } from "@/context/AuthContext";
import { Club } from "@/context/ClubContext";
import { COLOURS } from "@/lib/colours";
import { ordinal } from "@/lib/positions";
import { latestPlayOff } from "@/lib/seasons";

/** Once a season is over: where I finished, and whether I went up or down. Shown until it is dismissed. */
export function SeasonNews({ club }: { club: Club }) {
  const { username } = useAuth();
  const finish = club.league?.previous;
  const key = `season-news-${username}-${finish?.season}`;
  const [dismissed, setDismissed] = useState(() => { try { return localStorage.getItem(key) !== null; } catch { return true; } });
  if (!finish || dismissed) return null;
  const league = club.league!;
  const moved = league.season.number > finish.season && league.colours === finish.colours ? Math.sign(finish.division - league.division) : 0;
  const dismiss = () => { try { localStorage.setItem(key, "1"); } catch { /* shows again next time */ } setDismissed(true); };
  return (
    <section data-colours={finish.colours} className={`mb-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[10px] px-5 py-4 ${finish.champion ? "border border-turf bg-raised" : "bg-raised"}`} aria-label={`Season ${finish.season} is over`}>
      {finish.champion && <span className="grid size-12 shrink-0 place-items-center rounded-full bg-turf text-on-turf"><Icon name="season" size={24} /></span>}
      <p className="min-w-0 flex-1 basis-72">
        <strong className="block font-display text-2xl leading-tight">
          {finish.champion ? `You're the ${COLOURS[finish.colours].name} champion of season ${finish.season}.` : `Season ${finish.season} is over: you finished ${ordinal(finish.position)} of ${finish.places}.`}
        </strong>
        <span className="text-dim">
          {finish.champion ? "Next, the champions' play-off against the other two sides' champions. " : `${COLOURS[finish.colours].league}${finish.division > 1 ? `, division ${finish.division}` : ""}. `}
          {moved > 0 ? `You've been promoted to division ${league.division}.` : moved < 0 ? `You've been relegated to division ${league.division}.` : ""}
        </span>
      </p>
      <Link href="/rivalry" onClick={dismiss} className="btn btn-small">{finish.champion ? "See the play-off" : "See the champions"}</Link>
      <button onClick={dismiss} className="btn btn-quiet btn-small">Dismiss</button>
    </section>
  );
}

/** While the champions' play-off is on: my next match in it, or what's happening. */
export function PlayOffPanel({ club }: { club: Club }) {
  const latest = latestPlayOff(club);
  if (!latest || latest.playOff.finished) return null;
  const { season, playOff } = latest;
  const next = playOff.mine.find((f) => !f.match);
  const me = season.champions.find((c) => c.squadId === club.squad.id);
  return (
    <section className="panel overflow-hidden" aria-label="Champions' play-off">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 p-5 sm:px-7">
        <div className="min-w-0 flex-1 basis-72">
          <h2 className="!text-4xl">Champions&apos; play-off</h2>
          <p className="mt-1 text-dim">{me ? `As the ${COLOURS[me.colours].name} champion, you play the other two sides' champions to decide who won season ${season.number}.` : `The three champions of season ${season.number} play each other, one match an evening at 8pm.`}</p>
        </div>
        <Link href="/rivalry" className="btn btn-quiet">See the play-off</Link>
      </header>
      {next && <div className="border-t border-line"><MatchCard fixture={next} club={club} table={playOff.table} /></div>}
    </section>
  );
}
