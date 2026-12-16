"use client";

import Crest from "@/components/Crest";
import { AI_LEVELS, aiManagers, setAiLevel, useAiLevel } from "@/lib/ai";
import { SquadSummary } from "@/types/squad";

/** The AI manager at the chosen level, if its squad is ready. */
export function useChosenAi(squads: SquadSummary[]) {
  const level = useAiLevel();
  return aiManagers(squads).find((s) => s.difficulty === level && s.readyToPlay) ?? null;
}

export default function AiPicker({ squads }: { squads: SquadSummary[] }) {
  const level = useAiLevel();
  return (
    <fieldset className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <legend className="sr-only">Difficulty</legend>
      {aiManagers(squads).map((s) => (
        <label key={s.id} className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-turf ${s.difficulty === level ? "border-turf bg-raised" : "border-line hover:bg-raised"}`}>
          <input type="radio" name="ai-level" className="sr-only" checked={s.difficulty === level} onChange={() => setAiLevel(s.difficulty!)} />
          <Crest name={s.username} size={32} />
          <span className={`font-display text-2xl font-bold leading-none ${s.difficulty === level ? "text-turf" : ""}`}>{AI_LEVELS[s.difficulty!].label}</span>
        </label>
      ))}
    </fieldset>
  );
}
