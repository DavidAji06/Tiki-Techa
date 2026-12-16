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
  /** true for a league match. Missing until the backend has a league: every match is then a friendly */
  league?: boolean;
  /** squad whose manager started the match. Missing until the backend sends it */
  initiatedBySquadId?: number;
}

export interface MatchEvent {
  id: number;
  minute: number;
  eventType: "GOAL" | "YELLOW_CARD" | "RED_CARD";
  player: { id: number; name: string };
  /** which side the player was on. Missing until the backend sends it (see lib/match.ts) */
  homeSide?: boolean;
}

export interface BenchmarkResult {
  runs: number;
  aiWins: number;
  draws: number;
  userWins: number;
  aiWinRate: number;
}
