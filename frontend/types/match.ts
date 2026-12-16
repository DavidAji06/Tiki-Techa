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
}

export interface BenchmarkResult {
  runs: number;
  aiWins: number;
  draws: number;
  userWins: number;
  aiWinRate: number;
}
