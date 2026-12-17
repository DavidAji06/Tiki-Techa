import { Colours } from "@/lib/colours";
import { Player } from "./player";

export interface SquadPlayerEntry {
  id: number;
  player: Player;
  purchasePrice: number;
  starting: boolean;
  captain: boolean;
}

export interface Squad {
  user?: { id: number; username: string };
  id: number;
  budgetRemaining: number;
  createdAt: string;
}

export interface SquadResponse {
  squad: Squad;
  players: SquadPlayerEntry[];
}

export type AiLevel = "EASY" | "MEDIUM" | "HARD" | "EXPERT";

/** One row of GET /api/squads: used to pick an opponent. */
export interface SquadSummary {
  id: number;
  username: string;
  /** null for the AI managers who play friendlies and for anyone who hasn't picked yet */
  colours: Colours | null;
  ai: boolean;
  /** an AI manager who fills a league place, rather than one of the four who play friendlies */
  inLeagues: boolean;
  /** set only for AI managers */
  difficulty: AiLevel | null;
  playerCount: number;
  readyToPlay: boolean;
  /** ratings of the saved XI, as the match engine sees it; 0 when it isn't ready to play */
  attackRating: number;
  defenseRating: number;
}

/** GET /api/squads/{id}: any manager's squad, without the private parts (budget, what they paid). */
export interface SquadDetail {
  summary: SquadSummary;
  players: { player: Player; starting: boolean; captain: boolean }[];
}
