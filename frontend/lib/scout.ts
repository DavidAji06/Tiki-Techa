import { SquadPlayerEntry } from "@/types/squad";

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** My XI as the AI sees it (mirrors calculateAttackRating, calculateDefenseRating and scoutOpponent in MatchService). */
export function scoutReport(starters: SquadPlayerEntry[]) {
  const front = starters.filter((s) => s.player.positionId >= 3).map((s) => s.player);
  const back = starters.filter((s) => s.player.positionId <= 2).map((s) => s.player);
  const attack = mean(front.map((p) => p.goalsScored + p.assists));
  const defence = mean(back.map((p) => p.cleanSheets)) - mean(back.map((p) => p.goalsConceded)) * 0.1;
  return { attack, defence, target: defence < attack ? ("defence" as const) : ("attack" as const) };
}
