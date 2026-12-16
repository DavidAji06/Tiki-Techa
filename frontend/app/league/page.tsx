"use client";

import Link from "next/link";
import ClubGate from "@/components/ClubGate";
import LeagueTable from "@/components/LeagueTable";
import { LeagueMissing, Page, PageHeader, Panel } from "@/components/ui";

export default function LeaguePage() {
  return (
    <ClubGate title="League">
      {(club) => (
        <Page>
          <PageHeader title="League" aside={club.league && <Link href="/fixtures" className="btn">My fixtures</Link>}>
            Three points for a win, one for a draw. Goal difference separates managers level on points. Pick a manager to see their squad.
          </PageHeader>
          {club.league ? <section className="panel overflow-hidden"><LeagueTable rows={club.league.table} mySquadId={club.squad.id} full /></section> : <Panel><LeagueMissing /></Panel>}
        </Page>
      )}
    </ClubGate>
  );
}
