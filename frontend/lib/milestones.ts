import { Club } from "@/context/ClubContext";
import { AiLevel } from "@/types/squad";
import { fromMySide, streak } from "@/lib/match";

/** Targets worked out from the club itself, so there is nothing extra to store. */
export function milestones(club: Club) {
  const results = club.matches.map((m) => fromMySide(m, club.squad.id));
  const worth = club.players.reduce((n, p) => n + Number(p.player.nowCost), 0) + Number(club.squad.budgetRemaining);
  const position = club.league ? club.league.table.findIndex((r) => r.squadId === club.squad.id) + 1 : 0;
  const played = club.league?.fixtures.some((f) => f.match);
  const beat = (level: AiLevel) => results.some((r) => r.outcome === "W" && club.squads.find((s) => s.id === r.opponent.id)?.difficulty === level);
  return [
    { label: "Sign a full squad of 15", done: club.players.length === 15 },
    { label: "Win a match", done: results.some((r) => r.outcome === "W") },
    { label: "Keep a clean sheet", done: results.some((r) => r.theirs === 0) },
    { label: "Win three in a row", done: results.some((_, i) => streak(results.slice(i).map((r) => r.outcome)) >= 3) },
    { label: "Beat the Hard AI", done: beat("HARD") },
    { label: "Beat the Expert AI", done: beat("EXPERT") },
    { label: "Score five in a match", done: results.some((r) => r.mine >= 5) },
    { label: "Build a £105m club", done: worth >= 105 },
    ...(club.league ? [{ label: "Reach the top three", done: Boolean(played) && position > 0 && position <= 3 }] : []),
    { label: "Win a title", done: Boolean(club.seasons?.honours.some((h) => h.squadId === club.squad.id)) || club.privateLeagues.some((l) => l.champions.some((c) => c.squadId === club.squad.id)) },
  ];
}
