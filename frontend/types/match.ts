import { Player } from "./player";

export interface MatchSquad {
  id: number;
  user: { id: number; username: string };
}

/** The two league matches played each gameweek; see lib/matchTypes.ts for what they mean. */
export type MatchType = "SEASON" | "GAMEWEEK";
export type Plan = "ATTACK" | "BALANCED" | "DEFEND";

export interface Match {
  id: number;
  homeScore: number;
  awayScore: number;
  playedAt: string;
  /** whether this match moved player prices; only league matches do */
  pricesUpdated: boolean;
  homeSquad: MatchSquad;
  awaySquad: MatchSquad;
  /** false for a friendly */
  league: boolean;
  /** squad whose manager started the friendly; null for league matches, which nobody starts, and for old matches */
  initiatedBySquadId: number | null;
  /** null for friendlies and for matches from the old league */
  type: MatchType | null;
  /** null without a type, and in a private league that plays every evening */
  gameweek: number | null;
  /** the private league it was played in; its name is only known to its members */
  privateLeagueId: number | null;
  /** the season whose champions' play-off it was in; anyone can watch these */
  playOff: number | null;
  /** in a Gameweek Match, the real points each XI scored, added up */
  homePoints: number | null;
  awayPoints: number | null;
  // what the score came from, game plans included; null without a type
  homeAttack: number | null;
  homeDefense: number | null;
  awayAttack: number | null;
  awayDefense: number | null;
  homePlan: Plan | null;
  awayPlan: Plan | null;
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
  /** the real points that counted, in a Gameweek Match */
  gameweekPoints?: number | null;
  /** what his club form added, in a Season Match */
  clubForm?: number | null;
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
