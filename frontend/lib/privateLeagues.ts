import { Club } from "@/context/ClubContext";
import { LeagueFixture, LeagueSettings, PrivateLeague } from "@/types/league";
import { PlayOff } from "@/types/season";
import { deadlineText } from "./matchTypes";

export const PACES = {
  GAMEWEEK: { name: "Two matches a gameweek", short: "Two a gameweek", about: "A Season Match and a Gameweek Match each real gameweek, like your colour league." },
  EVENING: { name: "A match every evening", short: "Every evening", about: "One Season Match a day, at 8pm UK time. A season is over in days, not months." },
} as const;

export const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

/** How long a season lasts with this many managers. */
export function seasonLength({ pace, meetings }: Pick<LeagueSettings, "pace" | "meetings">, managers: number) {
  const matches = meetings * (managers - 1);
  // with an odd number of managers, someone sits out each round
  const rounds = meetings * (managers % 2 ? managers : managers - 1);
  const weeks = Math.ceil(rounds / 2);
  return `${matches} ${matches === 1 ? "match" : "matches"} each over ${pace === "EVENING" ? `${rounds} ${rounds === 1 ? "evening" : "evenings"}` : `${weeks} ${weeks === 1 ? "gameweek" : "gameweeks"}`}`;
}

export const isPlaying = (l: PrivateLeague) => l.season !== null && !l.season.finished;

/** My next match in a private league. */
export const nextMatch = (l: PrivateLeague) => (isPlaying(l) ? l.season!.fixtures.find((f) => !f.match) : undefined);

/** "Gameweek 20" or "Matchday 3" */
export const roundName = (f: LeagueFixture, league: PrivateLeague | null) => `${league?.pace === "EVENING" ? "Matchday" : "Gameweek"} ${f.gameweek}`;

/** One of my fixtures in any league. league is null for the colour league and the play-off; playOff is set for the play-off. */
export function findFixture(club: Club, test: (f: LeagueFixture) => boolean): { fixture: LeagueFixture; league: PrivateLeague | null; playOff: { season: number; playOff: PlayOff } | null } | null {
  for (const league of [null, ...club.privateLeagues]) {
    const fixture = (league ? league.season?.fixtures : club.league?.fixtures)?.find(test);
    if (fixture) return { fixture, league, playOff: null };
  }
  for (const s of club.seasons?.seasons ?? []) {
    const fixture = s.playOff?.mine.find(test);
    if (fixture) return { fixture, league: null, playOff: { season: s.number, playOff: s.playOff! } };
  }
  return null;
}

/** The first moment my XI is locked for any league match. */
export function nextDeadline(club: Club): string | null {
  const open = [club.league?.fixtures ?? [], ...club.privateLeagues.filter(isPlaying).map((l) => l.season!.fixtures), ...(club.seasons?.seasons ?? []).map((s) => s.playOff?.mine ?? [])]
    .flat().filter((f) => !f.locked && f.deadline);
  return open.reduce<string | null>((first, f) => (!first || new Date(f.deadline!) < new Date(first) ? f.deadline : first), null);
}

/** "Today, 20:00", "Tomorrow, 20:00" or the date */
export function whenText(iso: string) {
  const time = new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const day = new Date(iso).toDateString();
  return day === new Date().toDateString() ? `Today, ${time}` : day === tomorrow.toDateString() ? `Tomorrow, ${time}` : deadlineText(iso);
}

const INVITE = "league-invite";
/** Remembers the code from an invite link while its reader signs up and picks a squad. */
export function saveInvite(code: string) {
  try { localStorage.setItem(INVITE, code); } catch { /* they can still type it in */ }
}
export function savedInvite(): string | null {
  try { return localStorage.getItem(INVITE); } catch { return null; }
}
export function clearInvite() {
  try { localStorage.removeItem(INVITE); } catch { /* nothing to clear */ }
}
