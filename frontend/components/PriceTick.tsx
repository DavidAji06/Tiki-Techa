"use client";

import { useEffect, useState } from "react";
import { formatPrice } from "@/lib/api";

// ticks already shown, so paging back and forth doesn't replay them
const shown = new Set<string>();

/** A price that rolls from the one last seen to the current one, and simply shows the price if they match. */
export default function PriceTick({ id, value, from }: { id: number; value: number; from?: number }) {
  const now = Number(value);
  if (from === undefined || Math.abs(from - now) < 0.01) return <>{formatPrice(now)}</>;
  const key = `${id}:${from}:${now}`;
  return <Tick key={key} name={key} from={from} now={now} />;
}

function Tick({ name, from, now }: { name: string; from: number; now: number }) {
  const [play] = useState(() => !shown.has(name));
  useEffect(() => { shown.add(name); }, [name]);
  if (!play) return <>{formatPrice(now)}</>;
  return (
    <span className="tick" data-dir={now > from ? "up" : "down"}>
      <span className="tick-old" aria-hidden="true">{formatPrice(from)}</span>
      <span className="tick-new">{formatPrice(now)}</span>
    </span>
  );
}
