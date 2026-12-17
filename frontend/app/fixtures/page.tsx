"use client";

import Link from "next/link";
import ClubGate from "@/components/ClubGate";
import Crest from "@/components/Crest";
import NextGameweek from "@/components/NextGameweek";
import { EmptyState, LeagueMissing, OutcomeMark, Page, PageHeader, Panel } from "@/components/ui";
import { usePlay } from "@/components/usePlay";
import { Club } from "@/context/ClubContext";
import { fromMySide } from "@/lib/match";
import { startingXIProblem } from "@/lib/positions";
import { LeagueFixture } from "@/types/league";

export default function FixturesPage() {
  return <ClubGate title="Fixtures">{(club) => <Fixtures club={club} />}</ClubGate>;
}

function Fixtures({ club }: { club: Club }) {
  const { play, playing, error } = usePlay(club);
  const fixtures = club.league?.fixtures;
  if (!fixtures) return <Page><h1 className="mb-6">Fixtures</h1><Panel><LeagueMissing /></Panel></Page>;

  const played = fixtures.filter((f) => f.match).length;
  const ready = startingXIProblem(club.players.filter((p) => p.starting).map((p) => p.player.positionId)) === null;
  const opponents = [...new Map(fixtures.map((f) => [f.opponentSquadId, f.opponentUsername]))];

  const cell = (f: LeagueFixture | undefined) => {
    if (!f) return null;
    if (f.match) {
      const r = fromMySide(f.match, club.squad.id);
      return (
        <Link href={`/matches/${f.match.id}`} className="inline-flex min-h-11 items-center gap-3 rounded-md px-2 hover:bg-raised">
          <OutcomeMark outcome={r.outcome} /><span className="whitespace-nowrap font-display text-2xl font-bold">{r.mine}&ndash;{r.theirs}</span>
        </Link>
      );
    }
    if (!f.opponentReady) return <span className="text-dim">Waiting for their XI</span>;
    return <button className="btn btn-small" disabled={playing || !ready} aria-label={`Play ${f.opponentUsername} ${f.home ? "at home" : "away"}`} onClick={(e) => play(e, { squadId: f.opponentSquadId, username: f.opponentUsername }, { league: true, home: f.home })}>Play</button>;
  };

  return (
    <Page>
      <PageHeader title="Fixtures" aside={<p className="font-display text-3xl font-bold">{played} of {fixtures.length} played</p>}>
        You play every manager twice for points, once at home and once away. Play them in any order.
      </PageHeader>
      {club.nextGameweek && <div className="panel mb-4 px-5 py-3"><NextGameweek next={club.nextGameweek} /></div>}
      {!ready && <p className="mb-4 text-level">You need a full starting XI before you can play. <Link href="/squad" className="link">Pick your XI</Link></p>}
      {error && <p role="alert" className="mb-4 text-down">{error}</p>}
      {opponents.length ? (
        <section className="panel overflow-hidden">
          <table className="data">
            <thead><tr><th>Manager</th><th>At home</th><th>Away</th></tr></thead>
            <tbody>
              {opponents.map(([id, name]) => (
                <tr key={id}>
                  <td className="w-1/2 max-w-0"><span className="flex items-center gap-3"><Crest name={name} size={34} /><Link href={`/managers/${id}`} className="truncate font-semibold hover:text-turf hover:underline">{name}</Link></span></td>
                  <td>{cell(fixtures.find((f) => f.opponentSquadId === id && f.home))}</td>
                  <td>{cell(fixtures.find((f) => f.opponentSquadId === id && !f.home))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : <Panel><EmptyState title="No other managers yet">Fixtures appear as soon as another manager joins.</EmptyState></Panel>}
      {opponents.length > 0 && played === fixtures.length && <p className="mt-4">You&apos;re all caught up. <Link href="/matches" className="link">Play a friendly</Link></p>}
    </Page>
  );
}
