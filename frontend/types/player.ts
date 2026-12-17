/** One of a player's last few real gameweeks: GET /api/players/gameweeks?ids=1,2 */
export interface PlayerGameweek {
  playerId: number;
  gameweek: number;
  points: number;
  minutes: number;
  goals: number;
  assists: number;
}

export interface Player {
  id: number;
  name: string;
  team: {
    id: number;
    name: string;
    shortName: string;
  };
  positionId: number;
  totalPoints: number;
  nowCost: number;
  selectedByPercent: number;
  minutes: number;
  goalsScored: number;
  assists: number;
  cleanSheets: number;
  goalsConceded: number;
}
