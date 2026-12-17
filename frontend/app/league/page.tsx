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

export default function LeaguePage() {
  return (
    <ClubGate title="League">
      {({ league, squad }) => {
        if (!league) return <Page><LeagueTabs current="colours" colours={null} /><h1 className="mb-6">League</h1><Panel><LeagueMissing /></Panel></Page>;
        const started = league.table.some((r) => r.played);
        const current = league.fixtures.find((f) => !f.match)?.gameweek;
        return (
          <Page>
            <LeagueTabs current="colours" colours={league.colours} />
            <header className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-4">
              <ColoursBadge colours={league.colours} size={76} />
              <div className="min-w-0 flex-1 basis-72">
                <h1>{COLOURS[league.colours].league}{league.division > 1 && `, division ${league.division}`}</h1>
                <p className="mt-2 max-w-[62ch] text-dim">
                  Season {league.season.number}, gameweeks {league.season.firstGameweek} to {league.season.lastGameweek}. {started ? current && `Gameweek ${current} is next.` : league.season.startsAt && `It starts on ${deadlineText(league.season.startsAt)}.`} Three points for a win, one for a draw.
                </p>
              </div>
              {league.joined && <Link href="/fixtures" className="btn">My fixtures</Link>}
            </header>
            {!league.joined && <p className="mb-4 text-level">You get a place as soon as you have a full starting XI. <Link href="/squad" className="link">Pick your XI</Link></p>}
            <section className="panel overflow-hidden"><LeagueTable rows={league.table} mySquadId={squad.id} full /></section>
            {league.table.some((r) => r.ai) && <p className="mt-3 text-dim"><AiTag /> managers hold places until real ones join. A new manager takes over their points and the fixtures they have left.</p>}
          </Page>
        );
      }}
    </ClubGate>
  );
}
