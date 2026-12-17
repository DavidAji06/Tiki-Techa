import { Match } from "./match";

/** One row of GET /api/league/table, best first. */
export interface LeagueRow {
  squadId: number;
  username: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  /** most recent last, up to five letters, e.g. "WWDLW" */
  form: string;
  /** position at the start of today */
  previousPosition: number;
}

/** One row of GET /api/league/fixtures: one of my two matches against one manager. */
export interface LeagueFixture {
  opponentSquadId: number;
  opponentUsername: string;
  opponentReady: boolean;
  home: boolean;
  match: Match | null;
}

/** GET /api/fixtures/next-gameweek: when the next real gameweek's first match starts */
export interface NextGameweek {
  gameweek: number;
  kickoff: string;
}

/** One row of GET /api/players/price-movements?days=7 */
export interface PriceMovement {
  playerId: number;
  delta: number;
}
