export const POSITION_LABELS: Record<number, string> = {
  1: "GK",
  2: "DEF",
  3: "MID",
  4: "FWD",
};

export const POSITION_IDS = [1, 2, 3, 4] as const;

export function getPositionLabel(positionId: number): string {
  return POSITION_LABELS[positionId] ?? "Unknown";
}

/** Max players per position in a 15-player squad (mirrors TransferService on the backend). */
export const SQUAD_LIMITS: Record<number, number> = { 1: 2, 2: 5, 3: 5, 4: 3 };
export const SQUAD_SIZE = 15;
export const MAX_PER_TEAM = 3;

/** Allowed starting XI counts per position (mirrors LineupRules on the backend). */
const XI_RULES: Record<number, { min: number; max: number; name: string }> = {
  1: { min: 1, max: 1, name: "goalkeeper" },
  2: { min: 3, max: 5, name: "defenders" },
  3: { min: 2, max: 5, name: "midfielders" },
  4: { min: 1, max: 3, name: "forwards" },
};

export function countByPosition(positionIds: number[]): Record<number, number> {
  const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const id of positionIds) counts[id] = (counts[id] ?? 0) + 1;
  return counts;
}

/** @returns why the starting XI is invalid, or null when it is a legal lineup */
export function startingXIProblem(positionIds: number[]): string | null {
  if (positionIds.length !== 11) return `Pick exactly 11 starters (${positionIds.length} selected)`;
  const counts = countByPosition(positionIds);
  for (const id of POSITION_IDS) {
    const rule = XI_RULES[id];
    if (counts[id] < rule.min || counts[id] > rule.max) {
      return rule.min === rule.max
        ? `Start exactly ${rule.min} ${rule.name}`
        : `Start ${rule.min}–${rule.max} ${rule.name} (${counts[id]} selected)`;
    }
  }
  return null;
}

/** Formation string such as "4-4-2" (outfield players only). */
export function formation(positionIds: number[]): string {
  const counts = countByPosition(positionIds);
  return `${counts[2]}-${counts[3]}-${counts[4]}`;
}

/** Whether an incomplete XI could still grow into a legal one: no position is over its limit. */
export function withinXILimits(positionIds: number[]): boolean {
  const counts = countByPosition(positionIds);
  return positionIds.length <= 11 && POSITION_IDS.every((id) => counts[id] <= XI_RULES[id].max);
}

/** The highest-scoring legal XI from the given players, or as close as the squad allows. */
export function bestXI<T extends { positionId: number; totalPoints: number }>(players: T[]): T[] {
  const ranked = [...players].sort((a, b) => b.totalPoints - a.totalPoints);
  const picked = POSITION_IDS.flatMap((id) => ranked.filter((p) => p.positionId === id).slice(0, XI_RULES[id].min));
  for (const p of ranked) {
    if (picked.length >= 11) break;
    if (!picked.includes(p) && withinXILimits([...picked, p].map((x) => x.positionId))) picked.push(p);
  }
  return picked;
}

/** 1 -> "1st". */
export function ordinal(n: number) {
  const tail = n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${tail}`;
}
