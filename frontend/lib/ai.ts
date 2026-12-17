import { useSyncExternalStore } from "react";
import { AiLevel, SquadSummary } from "@/types/squad";

export const AI_LEVELS: Record<AiLevel, { label: string; blurb: string }> = {
  EASY: { label: "Easy", blurb: "A modest squad that doesn't scout you. Good for trying out a new XI." },
  MEDIUM: { label: "Medium", blurb: "Decent players, and it looks for your weaker side before kick-off." },
  HARD: { label: "Hard", blurb: "Close to the best squad money can buy, set up to exploit your weaker side." },
  EXPERT: { label: "Expert", blurb: "The strongest squad it can build for £100m, and it punishes any weakness." },
};
const ORDER = Object.keys(AI_LEVELS) as AiLevel[];

/** The AI managers who play friendlies, easiest first. */
export const aiManagers = (squads: SquadSummary[]) =>
  squads.filter((s) => s.difficulty && !s.inLeagues).sort((a, b) => ORDER.indexOf(a.difficulty!) - ORDER.indexOf(b.difficulty!));

const KEY = "ai-level";
const EVENT = "ai-level-change";
let chosen: AiLevel | null = null; // keeps working when storage is blocked

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}
function read(): AiLevel {
  if (chosen) return chosen;
  try {
    const saved = localStorage.getItem(KEY) as AiLevel | null;
    if (saved && saved in AI_LEVELS) return saved;
  } catch { /* use the default */ }
  return "MEDIUM";
}
/** The level this manager last picked, shared by every page that plays or tests against the AI. */
export const useAiLevel = () => useSyncExternalStore(subscribe, read, () => "MEDIUM" as AiLevel);
export function setAiLevel(level: AiLevel) {
  chosen = level;
  try { localStorage.setItem(KEY, level); } catch { /* remembered until the tab closes */ }
  window.dispatchEvent(new Event(EVENT));
}
