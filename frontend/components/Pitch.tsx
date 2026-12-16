"use client";

import { ReactNode } from "react";
import Shirt from "@/components/Shirt";
import { useMomentum } from "@/components/fx/useMomentum";
import { Player } from "@/types/player";

type Momentum = ReturnType<typeof useMomentum<number>>;

const surname = (name: string) => name.split(" ").slice(-1)[0];

export function PlayerToken({ player, momentum, note, selected, dimmed, onPick, size = 46 }: {
  player: Player; momentum: Momentum; note?: ReactNode; selected?: boolean; dimmed?: boolean; onPick?: () => void; size?: number;
}) {
  return (
    <button ref={momentum.register(player.id)} onPointerDown={momentum.onPointerDown(player.id)} onDragStart={(e) => e.preventDefault()}
      onClick={() => { if (!momentum.wasDrag()) onPick?.(); }} aria-pressed={onPick ? Boolean(selected) : undefined} aria-label={`${player.name}, ${player.team.name}`}
      className={`relative flex w-full max-w-[6.25rem] min-w-[3.6rem] select-none flex-col items-center rounded-md p-1 ${dimmed ? "opacity-40" : ""} ${selected ? "bg-turf text-on-turf" : ""}`}>
      <Shirt club={player.team.shortName} size={size} />
      <span className={`mt-1 max-w-full truncate rounded px-1.5 text-sm font-semibold leading-5 ${selected ? "" : "bg-surface text-ink"}`}>{surname(player.name)}</span>
      {note && <span className={`text-sm leading-5 ${selected ? "" : "text-ink"}`}>{note}</span>}
    </button>
  );
}

/** The pitch, attacking upwards, with players standing in lines by position. */
export function Pitch({ players, token, className = "" }: { players: Player[]; token: (p: Player) => ReactNode; className?: string }) {
  return (
    <div className={`relative overflow-hidden rounded-[10px] bg-grass ${className}`}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full text-chalk" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <g vectorEffect="non-scaling-stroke">
          <path vectorEffect="non-scaling-stroke" d="M3 3h94v94H3zM3 50h94M27 97V83h46v14M39 97v-6h22v6M27 3v14h46V3M39 3v6h22V3" />
          <ellipse vectorEffect="non-scaling-stroke" cx="50" cy="50" rx="13" ry="11" />
        </g>
      </svg>
      <div className="relative flex h-full flex-col justify-around gap-1 py-4">
        {[4, 3, 2, 1].map((pos) => (
          <div key={pos} className="flex min-h-[4.5rem] justify-around px-1 sm:px-4">
            {players.filter((p) => p.positionId === pos).map((p) => <div key={p.id} className="flex min-w-0 flex-1 justify-center">{token(p)}</div>)}
          </div>
        ))}
      </div>
    </div>
  );
}
