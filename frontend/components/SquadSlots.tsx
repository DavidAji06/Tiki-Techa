import PriceTick from "@/components/PriceTick";
import { surname } from "@/components/Pitch";
import { profit } from "@/components/PlayerDetails";
import Shirt from "@/components/Shirt";
import { Change } from "@/components/ui";
import { Club } from "@/context/ClubContext";
import { formatPrice } from "@/lib/api";
import { SQUAD_LIMITS, getPositionLabel } from "@/lib/positions";

// five to a row on a wide screen: defenders, midfielders, then keepers with forwards
const ORDER = [2, 3, 1, 4];

/** The 15 places in the squad: your players, each with a Sell button, and what is still missing. */
export default function SquadSlots({ club, lastPrices, selected, confirming, arrived, busy, onPick, onAskSell, onSell, onFill }: {
  club: Club; lastPrices: Record<number, number> | null; selected: number | null; confirming: number | null; arrived: number | null; busy: boolean;
  onPick: (id: number) => void; onAskSell: (id: number | null) => void; onSell: (id: number) => void; onFill: (positionId: number) => void;
}) {
  return (
    <ul className="grid auto-cols-[11.5rem] grid-flow-col gap-2 overflow-x-auto p-1 pb-3 lg:grid-flow-row lg:grid-cols-5 lg:overflow-visible lg:pb-1">
      {ORDER.flatMap((positionId) => {
        const mine = club.players.filter((p) => p.player.positionId === positionId);
        const label = getPositionLabel(positionId);
        return [
          ...mine.map(({ player: p, purchasePrice }) => (
            <li key={p.id} data-slot={p.id} data-pos={positionId} className={`slot flex h-[5.75rem] flex-col justify-between p-2 ${arrived === p.id ? "pop-in" : ""} ${selected === p.id ? "bg-raised" : "bg-surface"}`}>
              {confirming === p.id ? (
                <>
                  <p className="text-sm leading-5">Sell <strong>{surname(p.name)}</strong> for {formatPrice(p.nowCost)}?</p>
                  <div className="flex gap-1.5">
                    <button autoFocus className="btn btn-danger btn-small flex-1 !px-1" disabled={busy} onClick={() => onSell(p.id)} aria-label={`Yes, sell ${p.name}`}>Sell</button>
                    <button className="btn btn-quiet btn-small flex-1 !px-1" disabled={busy} onClick={() => onAskSell(null)}>Keep</button>
                  </div>
                </>
              ) : (
                <>
                  <button className="flex min-w-0 items-center gap-2 text-left" aria-pressed={selected === p.id} aria-label={`${p.name}, details`} onClick={() => onPick(p.id)}>
                    <Shirt club={p.team.shortName} size={30} />
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold leading-5">{surname(p.name)}</span><span className="block text-sm leading-5 text-dim">{label}, <PriceTick id={p.id} value={p.nowCost} from={lastPrices?.[p.id]} /></span></span>
                  </button>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-sm">{profit(p, purchasePrice) ? <Change value={profit(p, purchasePrice)} /> : <span className="text-dim">No profit yet</span>}</span>
                    <button className="btn btn-quiet !min-h-8 !px-3 !py-0 text-sm" disabled={busy} onClick={() => onAskSell(p.id)} aria-label={`Sell ${p.name}`}>Sell</button>
                  </div>
                </>
              )}
            </li>
          )),
          ...Array.from({ length: Math.max(0, SQUAD_LIMITS[positionId] - mine.length) }, (_, i) => (
            <li key={`${label}-${i}`} data-pos={positionId} className="slot slot-empty h-[5.75rem]">
              <button className="flex size-full flex-col items-center justify-center" onClick={() => onFill(positionId)}><span className="font-semibold">Needs a {label}</span><span className="text-sm text-dim">Show who I can afford</span></button>
            </li>
          )),
        ];
      })}
    </ul>
  );
}
