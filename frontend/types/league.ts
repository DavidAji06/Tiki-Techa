import { Colours } from "@/lib/colours";
import { Match, MatchType, Plan } from "./match";
import { Player } from "./player";

/** One row of the standings, best first. */
export interface LeagueRow {
  squadId: number;
  username: string;
  /** an AI manager keeping the place warm until a real one takes over */
  ai: boolean;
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

/** One of my league matches. The game plays it by itself. */
export interface LeagueFixture {
  id: number;
  gameweek: number;
  type: MatchType;
  home: boolean;
  opponentSquadId: number;
  opponentUsername: string;
  opponentAi: boolean;
  /** when my XI, captain and game plan are locked, which is also when a Season Match is played; null until the date is known */
  deadline: string | null;
  /** the gameweek's last real kick-off: a Gameweek Match is played once that match is over */
  lastKickoff: string | null;
  locked: boolean;
  plan: Plan;
  /** the result. An AI manager played it if I took over the place later */
  match: Match | null;
}

/** GET /api/league */
export interface League {
  season: { number: number; firstGameweek: number; lastGameweek: number; startsAt: string | null };
  colours: Colours;
  division: number;
  /** false until I have a full starting XI: then I'm only looking */
  joined: boolean;
  table: LeagueRow[];
  fixtures: LeagueFixture[];
  /** what my players' recent league matches add to their numbers in a Season Match, e.g. 0.04, by player id */
  clubForm: Record<number, number>;
}

export interface PreviewStarter {
  player: Player;
  captain: boolean;
  /** what counts for him: goals and assists or clean sheets in a Season Match, real points in a Gameweek Match */
  number: number;
  clubForm: number;
}
export interface PreviewSide {
  squadId: number;
  username: string;
  ai: boolean;
  /** before any game plan */
  attack: number;
  defense: number;
  xi: PreviewStarter[];
}
/** GET /api/league/fixtures/{id} */
export interface FixturePreview {
  fixture: LeagueFixture;
  home: PreviewSide;
  away: PreviewSide;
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
