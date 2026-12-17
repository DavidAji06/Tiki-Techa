import Link from "next/link";
import Crest from "@/components/Crest";
import { AiTag, TypeTag } from "@/components/MatchType";
import { OutcomeMark } from "@/components/ui";
import { PLANS, fixtureResult } from "@/lib/matchTypes";
import { roundName } from "@/lib/privateLeagues";
import { LeagueFixture, PrivateLeague } from "@/types/league";

/** All my fixtures in one league, a row for each gameweek or matchday. league is null for the colour league. */
export default function FixtureRows({ fixtures, mySquadId, league = null }: { fixtures: LeagueFixture[]; mySquadId: number; league?: PrivateLeague | null }) {
  const rounds = [...new Set(fixtures.map((f) => f.gameweek))];
  const current = fixtures.find((f) => !f.match)?.gameweek;
  return (
    <ol>
      {rounds.map((round) => {
        const pair = fixtures.filter((f) => f.gameweek === round);
        return (
          <li key={round} aria-current={round === current || undefined} className={`grid items-center gap-x-4 border-t border-line px-5 py-3 first:border-t-0 ${league?.pace === "EVENING" ? "sm:grid-cols-[9.5rem_minmax(0,1fr)]" : "lg:grid-cols-[9.5rem_minmax(0,1fr)_minmax(0,1fr)]"} ${round === current ? "bg-raised" : ""}`}>
            <div className={`flex items-baseline gap-3 ${league?.pace === "EVENING" ? "sm:block" : "lg:block"}`}><h3 className="!text-2xl">{roundName(pair[0], league)}</h3><p className="text-sm text-dim">{pair[0].deadline ? new Date(pair[0].deadline).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : "Date to come"}</p></div>
            {pair.map((f) => <Cell key={f.id} fixture={f} mySquadId={mySquadId} />)}
          </li>
        );
      })}
    </ol>
  );
}

function Cell({ fixture: f, mySquadId }: { fixture: LeagueFixture; mySquadId: number }) {
  const result = fixtureResult(f, mySquadId);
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
