import { ReactNode } from "react";
import FormChart from "@/components/FormChart";
import Shirt from "@/components/Shirt";
import { Change } from "@/components/ui";
import { formatPrice } from "@/lib/api";
import { getPositionLabel } from "@/lib/positions";
import { Player, PlayerGameweek } from "@/types/player";

export const profit = (player: Player, paid: number) => Math.round((Number(player.nowCost) - Number(paid)) * 10) / 10;

/** A player's name, numbers and recent points. `paid` is what you signed him for, if he's yours. */
export default function PlayerDetails({ player, paid, weeks }: { player: Player; paid?: number; weeks?: PlayerGameweek[] }) {
  const rows: [string, ReactNode][] = [
    ["Price now", formatPrice(player.nowCost)],
    ...(paid === undefined ? [] : [["You paid", formatPrice(paid)], ["Since signing", <Change key="c" value={profit(player, paid)} />]] as [string, ReactNode][]),
    ["Season points", player.totalPoints],
    ["Picked by", `${player.selectedByPercent}% of FPL`],
    ...(player.positionId >= 3 ? [["Goals", player.goalsScored], ["Assists", player.assists]] : [["Clean sheets", player.cleanSheets], ["Goals conceded", player.goalsConceded]]) as [string, ReactNode][],
  ];
  return (
    <>
      <div className="flex items-center gap-4">
        <span data-card><Shirt club={player.team.shortName} size={64} /></span>
        <div className="min-w-0"><h2 className="!text-3xl">{player.name}</h2><p className="mt-1 text-dim">{getPositionLabel(player.positionId)}, {player.team.name}</p></div>
      </div>
      <dl className="mt-5">
        {rows.map(([k, v]) => <div key={k} className="flex justify-between border-t border-line py-2"><dt className="text-dim">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
      </dl>
      {weeks?.length ? <div className="border-t border-line pt-4"><FormChart weeks={weeks} /></div> : null}
    </>
  );
}
