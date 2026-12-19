import { Club } from "@/context/ClubContext";
import { COLOURS } from "@/lib/colours";
import { Honour, PlayOff, SeasonReview } from "@/types/season";

/** The newest play-off there is, with its season. */
export function latestPlayOff(club: Club): { season: SeasonReview; playOff: PlayOff } | null {
  const season = club.seasons?.seasons.find((s) => s.playOff);
  return season ? { season, playOff: season.playOff! } : null;
}

/** Every title a manager has won, newest first. */
export const titlesOf = (honours: Honour[] | undefined, username: string) => honours?.filter((h) => h.username === username) ?? [];

/** "Tempo champion" or "Play-off winner" */
export const titleName = (h: Honour) => (h.colours ? `${COLOURS[h.colours].name} champion` : "Play-off winner");

/** One average, or a dash before there is any. */
export const average = (n: number | null) => (n === null ? "–" : n.toFixed(1));
