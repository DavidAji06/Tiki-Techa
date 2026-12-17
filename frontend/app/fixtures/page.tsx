"use client";

import Link from "next/link";
import ClubGate from "@/components/ClubGate";
import Crest from "@/components/Crest";
import { AiTag, TypeTag } from "@/components/MatchType";
import { LeagueMissing, OutcomeMark, Page, PageHeader, Panel } from "@/components/ui";
import { Club } from "@/context/ClubContext";
import { COLOURS } from "@/lib/colours";
import { MATCH_TYPES, PLANS, fixtureResult } from "@/lib/matchTypes";
import { LeagueFixture } from "@/types/league";
import { MatchType } from "@/types/match";

export default function FixturesPage() {
  return <ClubGate title="Fixtures">{(club) => <Fixtures club={club} />}</ClubGate>;
}

const TYPES: MatchType[] = ["SEASON", "GAMEWEEK"];

function Fixtures({ club }: { club: Club }) {
  const league = club.league;
  if (!league) return <Page><h1 className="mb-6">Fixtures</h1><Panel><LeagueMissing /></Panel></Page>;
  const played = league.fixtures.filter((f) => f.match).length;
  const gameweeks = [...new Set(league.fixtures.map((f) => f.gameweek))];
  const current = league.fixtures.find((f) => !f.match)?.gameweek;

  return (
    <Page>
      <PageHeader title="Fixtures" aside={league.joined && <p className="font-display text-3xl font-bold">{played} of {league.fixtures.length} played</p>}>
        Season {league.season.number} of the {COLOURS[league.colours].league}. You play two matches every gameweek, and they kick off by themselves.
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
          <ol>
            {gameweeks.map((gw) => {
              const pair = league.fixtures.filter((f) => f.gameweek === gw);
              return (
                <li key={gw} aria-current={gw === current || undefined} className={`grid items-center gap-x-4 border-t border-line px-5 py-3 first:border-t-0 lg:grid-cols-[9.5rem_minmax(0,1fr)_minmax(0,1fr)] ${gw === current ? "bg-raised" : ""}`}>
                  <div className="flex items-baseline gap-3 lg:block"><h2 className="!text-2xl">Gameweek {gw}</h2><p className="text-sm text-dim">{pair[0].deadline ? new Date(pair[0].deadline).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : "Date to come"}</p></div>
                  {pair.map((f) => <Cell key={f.id} fixture={f} club={club} />)}
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </Page>
  );
}

function Cell({ fixture: f, club }: { fixture: LeagueFixture; club: Club }) {
  const result = fixtureResult(f, club.squad.id);
  const inner = (
    <>
      <Crest name={f.opponentUsername} size={34} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2"><span className="truncate font-semibold">{f.opponentUsername}</span>{f.opponentAi && <AiTag />}</span>
        <span className="flex flex-wrap gap-x-2 text-sm text-dim"><TypeTag type={f.type} />{f.home ? "Home" : "Away"}{result && !result.mine && ", before you joined"}</span>
      </span>
      {result ? <><OutcomeMark outcome={result.outcome} /><span className="whitespace-nowrap font-display text-2xl font-bold">{result.scored}&ndash;{result.conceded}</span></>
        : f.locked ? <span className="text-sm text-dim">Waiting for full time</span> : f.plan !== "BALANCED" && <span className="text-sm font-semibold">{PLANS[f.plan].name}</span>}
    </>
  );
  const style = "flex min-h-14 min-w-0 items-center gap-3 rounded-md px-2 py-1";
  if (result && !result.mine) return <div className={style}>{inner}</div>;
  return <Link href={f.match ? `/matches/${f.match.id}` : `/fixtures/${f.id}`} className={`${style} hover:bg-raised`}>{inner}</Link>;
}
