import { Player } from "./player";

export interface SquadPlayerEntry {
  id: number;
  player: Player;
  purchasePrice: number;
  starting: boolean;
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

/** One row of GET /api/squads: used to pick an opponent. */
export interface SquadSummary {
  id: number;
  username: string;
  ai: boolean;
  playerCount: number;
  readyToPlay: boolean;
}
