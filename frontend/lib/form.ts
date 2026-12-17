import { PlayerGameweek } from "@/types/player";

const IN_FORM_POINTS = 5;
const IN_FORM_GAMES = 3;

export const averagePoints = (weeks: PlayerGameweek[]) =>
  weeks.length ? weeks.reduce((n, w) => n + w.points, 0) / weeks.length : 0;

/** In form: at least five points a gameweek lately, from at least three appearances. */
export const isInForm = (weeks: PlayerGameweek[] = []) =>
  averagePoints(weeks) >= IN_FORM_POINTS && weeks.filter((w) => w.minutes > 0).length >= IN_FORM_GAMES;
