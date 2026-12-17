import { LeagueRow } from "@/types/league";

/** Table order: points, goal difference, goals scored, name (mirrors LeagueTable on the backend). */
export const byStanding = (a: LeagueRow, b: LeagueRow) =>
  b.points - a.points || b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) || b.goalsFor - a.goalsFor || (a.username < b.username ? -1 : 1);

/** Where I'd stand after each result against an opponent, if one goal settles it. */
export function stakes(table: LeagueRow[], me: number, them: number) {
  const add = (r: LeagueRow, scored: number, conceded: number): LeagueRow => ({
    ...r, goalsFor: r.goalsFor + scored, goalsAgainst: r.goalsAgainst + conceded, points: r.points + (scored > conceded ? 3 : scored === conceded ? 1 : 0),
  });
  const place = (mine: number, theirs: number) =>
    table.map((r) => (r.squadId === me ? add(r, mine, theirs) : r.squadId === them ? add(r, theirs, mine) : r)).sort(byStanding).findIndex((r) => r.squadId === me) + 1;
  return { now: table.findIndex((r) => r.squadId === me) + 1, win: place(1, 0), draw: place(0, 0), lose: place(0, 1) };
}
