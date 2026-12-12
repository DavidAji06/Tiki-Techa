import { Player } from "./player";

export interface Transaction {
  id: number;
  type: "BUY" | "SELL";
  price: number;
  timestamp: string;
  player: Player;
}
