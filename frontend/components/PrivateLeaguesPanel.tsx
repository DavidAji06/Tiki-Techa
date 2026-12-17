import Link from "next/link";
import Crest from "@/components/Crest";
import { TypeTag } from "@/components/MatchType";
import { Panel } from "@/components/ui";
import { Club } from "@/context/ClubContext";
import { ordinal } from "@/lib/positions";
import { isPlaying, nextMatch, whenText } from "@/lib/privateLeagues";
import { PrivateLeague } from "@/types/league";

/** Where I stand and whom I play next in each private league. */
export default function PrivateLeaguesPanel({ club }: { club: Club }) {
  if (!club.privateLeagues.length) return null;
  return (
    <Panel title="Private leagues" flush action={<Link href="/leagues" className="link">All private leagues</Link>}>
      <ul>{club.privateLeagues.map((l) => <li key={l.id} className="border-t border-line"><LeagueLine league={l} mySquadId={club.squad.id} /></li>)}</ul>
    </Panel>
  );
}

export function LeagueLine({ league: l, mySquadId }: { league: PrivateLeague; mySquadId: number }) {
  const next = nextMatch(l);
  const place = l.season?.joined ? l.season.table.findIndex((r) => r.squadId === mySquadId) + 1 : 0;
  return (
    <div className="grid items-center gap-x-5 gap-y-2 px-5 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_auto]">
      <div className="min-w-0">
        <Link href={`/leagues/${l.id}`} className="block truncate pb-0.5 font-display text-2xl font-bold leading-tight hover:text-turf hover:underline">{l.name}</Link>
        <p className="text-sm text-dim">{!isPlaying(l) ? `In the lobby, ${l.members.length} joined` : place ? `${ordinal(place)} of ${l.season!.table.length}` : "You play from next season"}</p>
      </div>
      {next ? (
        <div className="flex min-w-0 items-center gap-3">
          <Crest name={next.opponentUsername} size={34} />
          <div className="min-w-0"><p className="truncate font-semibold">{next.opponentUsername}</p><p className="flex flex-wrap gap-x-2 text-sm text-dim"><TypeTag type={next.type} short />{next.type === "GAMEWEEK" && next.locked ? "Waiting for full time" : next.deadline ? whenText(next.deadline) : "Date to come"}</p></div>
        </div>
      ) : <p className="text-sm text-dim">{isPlaying(l) ? "" : l.champions[0] ? `${l.champions[0].username} won season ${l.champions[0].season}` : "The first season hasn't started"}</p>}
      <Link href={next ? `/fixtures/${next.id}` : `/leagues/${l.id}`} className="btn btn-quiet btn-small justify-self-start">{next ? "See the match-up" : "Open"}</Link>
    </div>
  );
}
