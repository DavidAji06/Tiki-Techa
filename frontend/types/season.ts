import { Colours } from "@/lib/colours";
import { LeagueFixture, LeagueRow } from "./league";
import { Match } from "./match";

/**
 * One side, judged on the real points its managers' XIs score: league points can't compare the sides, as every
 * colour league match is between two managers of the same side.
 */
export interface SideStanding {
  colours: Colours;
  managers: number;
  /** a side with no real managers yet is judged by its AI managers */
  ai: boolean;
  /** points per manager per gameweek; null before any gameweek counts */
  average: number | null;
  /** the same, in the latest gameweek that counts */
  lastGameweek: number | null;
  gameweeksWon: number;
  /** how many gameweeks count so far */
  gameweeks: number;
}

/** A side's champion, or until the season is over (decided false) whoever leads the race. */
export interface Champion {
  colours: Colours;
  squadId: number;
  username: string;
  ai: boolean;
  points: number;
  played: number;
  decided: boolean;
}

export interface PlayOffFixture {
  id: number;
  /** which evening, from 1 */
  matchday: number;
  kickoff: string;
  homeSquadId: number;
  homeUsername: string;
  awaySquadId: number;
  awayUsername: string;
  locked: boolean;
  match: Match | null;
}

/** The three champions of a season, one Season Match an evening. */
export interface PlayOff {
  finished: boolean;
  championSquadId: number | null;
  table: LeagueRow[];
  fixtures: PlayOffFixture[];
  /** my own fixtures, if I'm one of the champions */
  mine: LeagueFixture[];
}

export interface SeasonReview {
  number: number;
  firstGameweek: number;
  lastGameweek: number;
  finished: boolean;
  /** best average first */
  sides: SideStanding[];
  champions: Champion[];
  /** null until the season is over */
  playOff: PlayOff | null;
}

/** A title won. colours is null for the play-off. */
export interface Honour {
  season: number;
  colours: Colours | null;
  squadId: number;
  username: string;
  ai: boolean;
}

/** GET /api/seasons: the latest two seasons, newest first, and every title ever won */
export interface Seasons {
  seasons: SeasonReview[];
  honours: Honour[];
}
