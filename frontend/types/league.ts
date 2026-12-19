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

/** One of my matches in a colour or private league. The game plays it by itself. */
export interface LeagueFixture {
  id: number;
  /** the matchday, in a private league that plays every evening */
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
  /** startsAt is the first deadline, null once the season is over */
  season: { number: number; firstGameweek: number; lastGameweek: number; startsAt: string | null; finished: boolean };
  colours: Colours;
  division: number;
  /** false until I have a full starting XI: then I'm only looking */
  joined: boolean;
  table: LeagueRow[];
  fixtures: LeagueFixture[];
  /** what my players' recent league matches add to their numbers in a Season Match, e.g. 0.04, by player id */
  clubForm: Record<number, number>;
  /** the side's champion, once the season is over and if this is the first division */
  championSquadId: number | null;
  /** who would go up and who down if the season ended now; both empty if the side has one division */
  movement: { up: number[]; down: number[] };
  /** where I finished in my latest season that is over, or null */
  previous: Finish | null;
}

export interface Finish {
  season: number;
  colours: Colours;
  division: number;
  position: number;
  /** how many were in that table */
  places: number;
  /** I won the side's title */
  champion: boolean;
}

/** When a private league plays: two matches every real gameweek, or a Season Match every evening. */
export type Pace = "GAMEWEEK" | "EVENING";

export interface LeagueSettings {
  name: string;
  /** places, all filled with AI managers if fillWithAi; otherwise always 20 */
  size: number;
  fillWithAi: boolean;
  pace: Pace;
  /** how many times everyone plays everyone in a season */
  meetings: number;
}

/** One of GET /api/private-leagues: a league whose members joined with its code */
export interface PrivateLeague extends LeagueSettings {
  id: number;
  code: string;
  /** who runs it */
  ownerSquadId: number;
  members: { squadId: number; username: string }[];
  /** the season being played, or the last one if the league is back in its lobby; null before the first */
  season: {
    number: number;
    finished: boolean;
    /** false if I joined too late to get a place: I play from the next season */
    joined: boolean;
    table: LeagueRow[];
    fixtures: LeagueFixture[];
    clubForm: Record<number, number>;
  } | null;
  /** past winners, newest first; season is which one they won */
  champions: { season: number; squadId: number; username: string; ai: boolean }[];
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
