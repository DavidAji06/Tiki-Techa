/** The three sides a manager can belong to. Mirrors Colours on the backend. */
export type Colours = "TEMPO" | "RIOT" | "BASTION";

export const COLOURS: Record<Colours, { name: string; league: string; style: string; motto: string }> = {
  TEMPO: { name: "Tempo", league: "Tempo League", style: "Patient passing. Keep the ball and wait for the gap.", motto: "Let the ball do the running" },
  RIOT: { name: "Riot", league: "Riot League", style: "High pressing. Attack from the first whistle.", motto: "Never let them breathe" },
  BASTION: { name: "Bastion", league: "Bastion League", style: "Deep defending. Soak it up, then hit on the break.", motto: "None shall pass" },
};
export const COLOUR_KEYS = Object.keys(COLOURS) as Colours[];

/** Remembered so the right colours are there from the first paint; app/layout.tsx reads it. */
export const COLOURS_KEY = "colours";
