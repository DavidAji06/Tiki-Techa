import Link from "next/link";
import Crest from "@/components/Crest";
import Icon from "@/components/Icon";
import { TypeTag } from "@/components/MatchType";
import { OutcomeMark } from "@/components/ui";
import { fromMySide, timeAgo } from "@/lib/match";
import { Match } from "@/types/match";

export default function Results({ matches, mySquadId }: { matches: Match[]; mySquadId: number }) {
  return (
    <ul>
      {matches.map((m) => {
        const { home, mine, theirs, opponent, outcome } = fromMySide(m, mySquadId);
        return (
          <li key={m.id} className="border-t border-line">
            <Link href={`/matches/${m.id}`} className="flex min-h-14 items-center gap-3 px-5 py-2 hover:bg-raised">
              <OutcomeMark outcome={outcome} />
              <span className="w-12 whitespace-nowrap font-display text-2xl font-bold" aria-label={`${mine} to ${theirs}`}>{mine}&ndash;{theirs}</span>
              <Crest name={opponent.user.username} size={28} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{opponent.user.username}</span>
                <span className="flex min-w-0 items-center gap-1.5 text-sm text-dim">{m.type && <TypeTag type={m.type} short />}<span className="truncate">{m.type ? "" : m.league ? "Old league, " : "Friendly, "}{home ? "home" : "away"}, {timeAgo(m.playedAt)}</span></span>
              </span>
              <Icon name="right" size={12} className="text-dim max-sm:hidden" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
