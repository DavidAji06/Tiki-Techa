import { Player } from "./player";

export interface MatchSquad {
  id: number;
  user: { id: number; username: string };
}

export interface Match {
  id: number;
  homeScore: number;
  awayScore: number;
  playedAt: string;
  /** whether this match moved player prices (only the first match a squad starts each day does) */
  pricesUpdated: boolean;
  homeSquad: MatchSquad;
  awaySquad: MatchSquad;
  /** false for a friendly */
  league: boolean;
  /** squad whose manager started the match; null for old matches */
  initiatedBySquadId: number | null;
}

export interface MatchEvent {
  id: number;
  minute: number;
  eventType: "GOAL" | "YELLOW_CARD" | "RED_CARD";
  player: { id: number; name: string };
  /** which side the player was on; null for old matches (see withSides in lib/match.ts) */
  homeSide: boolean | null;
  /** who set up a goal; null for solo goals and cards, and missing or null for old matches */
  assistPlayer?: { id: number; name: string } | null;
}

/** One row of GET /api/matches/{id}/performances, best first. Old matches have none. */
export interface Performance {
  player: Player;
  homeSide: boolean;
  captain: boolean;
  rating: number;
  goals: number;
  assists: number;
  /** what this match did to his price */
  priceChange: number;
}

/** GET /api/matches/head-to-head/{squadId}, from my side */
export interface HeadToHead {
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  /** most recent last */
  form: string;
}

export interface BenchmarkResult {
  runs: number;
  aiWins: number;
  draws: number;
  userWins: number;
  aiWinRate: number;
}
