"use client";

import { useId } from "react";
import { useClub } from "@/context/ClubContext";
import { Colours } from "@/lib/colours";

const COLOURS = ["#3f6b4a", "#8c3b35", "#2f5573", "#a67a2c", "#5b4a78", "#2f6f6a", "#8a5a34", "#4c5a63"];

function hash(text: string) {
  let h = 7;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

export function initials(name: string) {
  const parts = name.split(/[^A-Za-z0-9]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? parts[0]?.[1] ?? "")).toUpperCase();
}

/** The two colours of a manager's crest. */
export function crestColours(name: string): [string, string] {
  const h = hash(name);
  return [COLOURS[h % COLOURS.length], COLOURS[(h + 1 + ((h >> 4) % (COLOURS.length - 1))) % COLOURS.length]];
}

/** A five-pointed star, as a path. */
function star(cx: number, cy: number, r: number) {
  return Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.45 : r;
    return `${i ? "L" : "M"}${(cx + d * Math.cos(a)).toFixed(2)} ${(cy + d * Math.sin(a)).toFixed(2)}`;
  }).join("") + "Z";
}

/** Every manager gets a crest, worked out from their username, with an edge in their side's colour and a star for each title, up to three. */
export default function Crest({ name, size = 40, colours }: { name: string; size?: number; colours?: Colours | null }) {
  const { state } = useClub();
  const side = colours ?? (state.status === "ready" ? state.club.squads.find((s) => s.username === name)?.colours : null);
  const stars = Math.min(3, state.status === "ready" ? state.club.seasons?.honours.filter((h) => h.username === name).length ?? 0 : 0);
  const id = useId();
  const h = hash(name);
  const [a, b] = crestColours(name);
  const pattern = [
    <path key="half" d="M24 0h24v56H24z" />,
    <path key="stripes" d="M6 0h9v56H6zM33 0h9v56h-9z" />,
    <path key="sash" d="M0 40 40 0h14v6L0 58z" />,
    <path key="hoops" d="M0 8h48v9H0zM0 38h48v9H0z" />,
    <path key="chevron" d="M0 18 24 40l24-22v15L24 55 0 33z" />,
  ][(h >> 8) % 5];
  return (
    <svg viewBox="0 0 48 56" width={(size * 48) / 56} height={size} className="shrink-0" data-colours={side ?? undefined} aria-hidden="true">
      <clipPath id={id}><path d="M4 3h40v26c0 13-8 20-20 25C12 49 4 42 4 29V3Z" /></clipPath>
      <g clipPath={`url(#${id})`}>
        <path d="M0 0h48v56H0z" fill={a} />
        <g fill={b}>{pattern}</g>
      </g>
      <path d="M4 3h40v26c0 13-8 20-20 25C12 49 4 42 4 29V3Z" fill="none" stroke={side ? "var(--c-turf)" : "#e9ece4"} strokeWidth={side ? 4 : 2.5} />
      <text x="24" y="33" textAnchor="middle" fontFamily="var(--font-display)" fontWeight="800" fontSize="23" fill="#fff" stroke="#10180f" strokeOpacity=".55" strokeWidth="3" paintOrder="stroke">{initials(name)}</text>
      {Array.from({ length: stars }, (_, i) => <path key={i} d={star(24 + (i - (stars - 1) / 2) * 11.5, 10, 5.5)} fill="#f2c94c" stroke="#10180f" strokeWidth="1.4" strokeLinejoin="round" />)}
    </svg>
  );
}
