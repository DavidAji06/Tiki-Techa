import { PlayerForm, PlayerGameweek } from "@/types/player";

const IN_FORM_POINTS = 5;
const IN_FORM_GAMES = 3;

export const averagePoints = (weeks: PlayerGameweek[]) =>
  weeks.length ? weeks.reduce((n, w) => n + w.points, 0) / weeks.length : 0;

/** In form: at least five points a gameweek lately, from at least three appearances. */
export const inForm = (f: PlayerForm | undefined) =>
  Boolean(f && f.points >= IN_FORM_POINTS * f.gameweeks && f.appearances >= IN_FORM_GAMES);

/** The same numbers GET /api/players/form sends, worked out from the gameweeks themselves. */
export const formOf = (playerId: number, weeks: PlayerGameweek[]): PlayerForm =>
  ({ playerId, points: weeks.reduce((n, w) => n + w.points, 0), appearances: weeks.filter((w) => w.minutes > 0).length, gameweeks: weeks.length });

export const isInForm = (weeks: PlayerGameweek[] = []) => weeks.length > 0 && inForm(formOf(weeks[0].playerId, weeks));
