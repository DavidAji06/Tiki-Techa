import { Match, MatchEvent } from "@/types/match";
import { SquadSummary } from "@/types/squad";

export type Outcome = "W" | "D" | "L";

/** A match described from one squad's point of view. */
export function fromMySide(match: Match, mySquadId: number) {
  const home = match.homeSquad.id === mySquadId;
  const mine = home ? match.homeScore : match.awayScore;
  const theirs = home ? match.awayScore : match.homeScore;
  const opponent = home ? match.awaySquad : match.homeSquad;
  const outcome: Outcome = mine > theirs ? "W" : mine < theirs ? "L" : "D";
  return { home, mine, theirs, opponent, outcome };
}

/**
 * Whether I started this match. Nobody starts a league match. Old matches don't say who did, but followed a
 * rule: the manager who started it was at home, except against the AI, which was always at home.
 */
export function startedByMe(match: Match, mySquadId: number, squads: SquadSummary[]): boolean {
  if (match.type) return false;
  if (match.initiatedBySquadId !== null) return match.initiatedBySquadId === mySquadId;
  const { home, opponent } = fromMySide(match, mySquadId);
  return home || Boolean(squads.find((s) => s.id === opponent.id)?.ai);
}

/**
 * Works out each event's side. Matches played before the backend recorded it are inferred from my
 * current squad; if the goals then don't add up to the score (a scorer has since been sold, or both squads
 * own him) the sides can't be trusted and null is returned.
 */
export function withSides(match: Match, events: MatchEvent[], mySquadId: number, myPlayerIds: Set<number>) {
  const iAmHome = match.homeSquad.id === mySquadId;
  const sided = events
    .map((e) => ({ ...e, homeSide: e.homeSide ?? (myPlayerIds.has(e.player.id) ? iAmHome : !iAmHome) }))
    .sort((a, b) => a.minute - b.minute);
  const homeGoals = sided.filter((e) => e.eventType === "GOAL" && e.homeSide).length;
  const awayGoals = sided.filter((e) => e.eventType === "GOAL" && !e.homeSide).length;
  return homeGoals === match.homeScore && awayGoals === match.awayScore ? sided : null;
}

export function streak(outcomes: Outcome[]): number {
  let n = 0;
  while (outcomes[n] === "W") n++;
  return n;
}

export function timeAgo(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

const watchedKey = (id: number) => `watched-match-${id}`;
export function isWatched(id: number) {
  try { return sessionStorage.getItem(watchedKey(id)) !== null; } catch { return true; }
}
export function markWatched(id: number) {
  try { sessionStorage.setItem(watchedKey(id), "1"); } catch { /* ignore */ }
}
