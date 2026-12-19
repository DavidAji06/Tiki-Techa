"use client";

import Link from "next/link";
import ClubGate from "@/components/ClubGate";
import ColoursBadge from "@/components/ColoursBadge";
import LeagueTable from "@/components/LeagueTable";
import LeagueTabs from "@/components/LeagueTabs";
import { AiTag } from "@/components/MatchType";
import { LeagueMissing, Page, Panel } from "@/components/ui";
import { COLOURS } from "@/lib/colours";
import { deadlineText } from "@/lib/matchTypes";
import { ordinal } from "@/lib/positions";

export default function LeaguePage() {
  return (
    <ClubGate title="League">
      {({ league, squad }) => {
        if (!league) return <Page><LeagueTabs current="colours" colours={null} /><h1 className="mb-6">League</h1><Panel><LeagueMissing /></Panel></Page>;
        const started = league.table.some((r) => r.played);
        const current = league.fixtures.find((f) => !f.match)?.gameweek;
        const champion = league.table.find((r) => r.squadId === league.championSquadId);
        const last = league.previous && league.previous.season < league.season.number && league.previous.colours === league.colours ? league.previous : null;
        const zones = league.movement.up.length + league.movement.down.length > 0 && started;
        return (
          <Page>
            <LeagueTabs current="colours" colours={league.colours} />
            <header className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-4">
              <ColoursBadge colours={league.colours} size={76} />
              <div className="min-w-0 flex-1 basis-72">
                <h1>{COLOURS[league.colours].league}{league.division > 1 && `, division ${league.division}`}</h1>
                <p className="mt-2 max-w-[62ch] text-dim">
                  Season {league.season.number}, gameweeks {league.season.firstGameweek} to {league.season.lastGameweek}. {league.season.finished ? <>The season is over{champion && <>: <Link href="/rivalry" className="link">{champion.username}</Link> is the {COLOURS[league.colours].name} champion</>}. The next one starts when its real gameweeks are known.</>
                    : <>{started ? current && `Gameweek ${current} is next.` : league.season.startsAt && `It starts on ${deadlineText(league.season.startsAt)}.`} Three points for a win, one for a draw.</>}
                  {last && ` Last season you finished ${ordinal(last.position)}${last.division !== league.division ? `, in division ${last.division}: ${last.division > league.division ? "promoted" : "relegated"}` : ""}.`}
                </p>
              </div>
              {league.joined && <Link href="/fixtures" className="btn">My fixtures</Link>}
            </header>
            {!league.joined && <p className="mb-4 text-level">{league.season.finished ? "You get a place in the next season once you have a full starting XI." : "You get a place as soon as you have a full starting XI."} <Link href="/squad" className="link">Pick your XI</Link></p>}
            <section className="panel overflow-hidden"><LeagueTable rows={league.table} mySquadId={squad.id} full zones={zones ? league.movement : undefined} championSquadId={league.championSquadId} /></section>
            {zones && (
              <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-dim">
                {league.movement.up.length > 0 && <span className="flex items-center gap-2"><span className="h-4 w-1 rounded bg-up" />Going up to division {league.division - 1}</span>}
                {league.movement.down.length > 0 && <span className="flex items-center gap-2"><span className="h-4 w-1 rounded bg-down" />Going down to division {league.division + 1}</span>}
                <span>if the season ended now. Three real managers move each way; AI managers give up their places first.</span>
              </p>
            )}
            {league.table.some((r) => r.ai) && <p className="mt-3 text-dim"><AiTag /> managers hold places until real ones join. A new manager takes over their points and the fixtures they have left.</p>}
          </Page>
        );
      }}
    </ClubGate>
  );
}
