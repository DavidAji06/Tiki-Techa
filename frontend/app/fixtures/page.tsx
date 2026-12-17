"use client";

import Link from "next/link";
import ClubGate from "@/components/ClubGate";
import FixtureRows from "@/components/FixtureRows";
import { TypeTag } from "@/components/MatchType";
import { LeagueMissing, Page, PageHeader, Panel } from "@/components/ui";
import { Club } from "@/context/ClubContext";
import { COLOURS } from "@/lib/colours";
import { MATCH_TYPES } from "@/lib/matchTypes";
import { MatchType } from "@/types/match";

export default function FixturesPage() {
  return <ClubGate title="Fixtures">{(club) => <Fixtures club={club} />}</ClubGate>;
}

const TYPES: MatchType[] = ["SEASON", "GAMEWEEK"];

function Fixtures({ club }: { club: Club }) {
  const league = club.league;
  if (!league) return <Page><h1 className="mb-6">Fixtures</h1><Panel><LeagueMissing /></Panel></Page>;
  const played = league.fixtures.filter((f) => f.match).length;

  return (
    <Page>
      <PageHeader title="Fixtures" aside={league.joined && <p className="font-display text-3xl font-bold">{played} of {league.fixtures.length} played</p>}>
        Season {league.season.number} of the {COLOURS[league.colours].league}. You play two matches every gameweek, and they kick off by themselves.{club.privateLeagues.length > 0 && <> Your private leagues keep <Link href="/leagues" className="link">their own fixtures</Link>.</>}
      </PageHeader>
      <div className="mb-4 grid gap-4 md:grid-cols-2">
        {TYPES.map((t) => (
          <section key={t} data-kind={t} className="panel kind-card px-5 py-4">
            <TypeTag type={t} large /><p className="mt-1 font-semibold">{MATCH_TYPES[t].rule}</p>
            <p className="mt-1 text-dim">{t === "SEASON" ? "Kicks off as soon as the gameweek starts. Goals, assists and clean sheets from the whole season count, along with your players' form for your club." : "Kicks off once the gameweek's last real match is over. Only the real points your XI scored that week count."}</p>
          </section>
        ))}
      </div>
      {!league.joined ? <Panel><p className="text-dim">Your fixtures appear here as soon as you have a full starting XI. <Link href="/squad" className="link">Pick your XI</Link></p></Panel> : (
        <section className="panel overflow-hidden">
          <FixtureRows fixtures={league.fixtures} mySquadId={club.squad.id} />
        </section>
      )}
    </Page>
  );
}
