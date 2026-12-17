import { averagePoints } from "@/lib/form";
import { Player, PlayerGameweek } from "@/types/player";

/** The same as on the backend: a captain's goals, assists, clean sheets or points count a quarter more. */
const CAPTAIN_WEIGHT = 1.25;

export const isAttacker = (p: Player) => p.positionId >= 3;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export interface Strength { attack: number; defence: number }

/** What a player's season counts for: goals and assists, or clean sheets. */
export const seasonNumber = (p: Player) => (isAttacker(p) ? p.goalsScored + p.assists : p.cleanSheets);

/** An XI in a Season Match (mirrors LeagueRatings.season). */
export function seasonStrength(xi: Player[], captain: number | null | undefined, clubForm: Record<number, number> = {}): Strength {
  const value = (p: Player) => seasonNumber(p) * (p.id === captain ? CAPTAIN_WEIGHT : 1) * (1 + (clubForm[p.id] ?? 0));
  const back = xi.filter((p) => !isAttacker(p));
  return { attack: mean(xi.filter(isAttacker).map(value)), defence: mean(back.map(value)) - mean(back.map((p) => p.goalsConceded)) * 0.1 };
}

/** An XI in a Gameweek Match, given each player's points (mirrors LeagueRatings.gameweek). */
export function pointsStrength(xi: Player[], captain: number | null | undefined, points: (id: number) => number): Strength {
  const value = (p: Player) => points(p.id) * (p.id === captain && points(p.id) > 0 ? CAPTAIN_WEIGHT : 1);
  return { attack: mean(xi.filter(isAttacker).map(value)), defence: mean(xi.filter((p) => !isAttacker(p)).map(value)) };
}

/** Nobody has points in a gameweek that hasn't started, so recent weeks are the best guide to it. */
export const recentStrength = (xi: Player[], captain: number | null | undefined, weeks: Map<number, PlayerGameweek[]>) =>
  pointsStrength(xi, captain, (id) => averagePoints(weeks.get(id) ?? []));
