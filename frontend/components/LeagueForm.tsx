"use client";

import { useState } from "react";
import { PACES, seasonLength, times } from "@/lib/privateLeagues";
import { LeagueSettings, Pace } from "@/types/league";

const SIZES = [4, 6, 8, 10, 12, 14, 16, 18, 20];
const NEW: LeagueSettings = { name: "", size: 8, fillWithAi: true, pace: "EVENING", meetings: 2 };

/** A private league's settings, for a new league or one in its lobby. */
export default function LeagueForm({ from = NEW, members = 1, submit, busy, error, onSave, onCancel }: {
  from?: LeagueSettings; members?: number; submit: string; busy: boolean; error: string | null; onSave: (settings: LeagueSettings) => void; onCancel?: () => void;
}) {
  const [s, setS] = useState<LeagueSettings>({ name: from.name, size: from.fillWithAi ? from.size : NEW.size, fillWithAi: from.fillWithAi, pace: from.pace, meetings: from.meetings });
  const set = (change: Partial<LeagueSettings>) => setS((old) => ({ ...old, ...change }));
  const radio = "flex min-h-11 cursor-pointer gap-3 rounded-md border border-line p-3 has-checked:border-turf has-checked:bg-raised has-focus-visible:outline-2 has-focus-visible:outline-turf";
  return (
    <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); onSave(s); }}>
      <div>
        <label htmlFor="league-name" className="mb-1 block font-semibold">League name</label>
        <input id="league-name" className="field" value={s.name} onChange={(e) => set({ name: e.target.value })} minLength={3} maxLength={30} required autoComplete="off" />
      </div>
      <fieldset>
        <legend className="mb-1.5 font-semibold">When do you play?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(PACES) as Pace[]).reverse().map((p) => (
            <label key={p} className={radio}>
              <input type="radio" name="pace" className="mt-1 size-4 shrink-0 accent-turf" checked={s.pace === p} onChange={() => set({ pace: p })} />
              <span><span className="block font-semibold">{PACES[p].name}</span><span className="text-sm text-dim">{PACES[p].about}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-1.5 font-semibold">Who plays?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {([[true, "Fill up with AI managers", "Empty places go to AI managers of mixed strength."], [false, "Only people who join", "You need at least two, and there's room for 20."]] as const).map(([ai, title, about]) => (
            <label key={title} className={radio}>
              <input type="radio" name="fill" className="mt-1 size-4 shrink-0 accent-turf" checked={s.fillWithAi === ai} onChange={() => set({ fillWithAi: ai })} />
              <span><span className="block font-semibold">{title}</span><span className="text-sm text-dim">{about}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        {s.fillWithAi && (
          <div>
            <label htmlFor="league-size" className="mb-1 block font-semibold">Managers</label>
            <select id="league-size" className="field" value={s.size} onChange={(e) => set({ size: Number(e.target.value) })}>{SIZES.filter((n) => n >= members).map((n) => <option key={n}>{n}</option>)}</select>
          </div>
        )}
        <div>
          <label htmlFor="league-meetings" className="mb-1 block font-semibold">Everyone plays everyone</label>
          <select id="league-meetings" className="field" value={s.meetings} onChange={(e) => set({ meetings: Number(e.target.value) })}>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{times(n)}</option>)}</select>
        </div>
      </div>
      <p className="text-dim">{s.fillWithAi ? `A season is ${seasonLength(s, s.size)}.` : "The season's length depends on how many join."}</p>
      {error && <p role="alert" className="text-down">{error}</p>}
      <div className="flex flex-wrap gap-2"><button className="btn" disabled={busy}>{submit}</button>{onCancel && <button type="button" className="btn btn-quiet" onClick={onCancel}>Cancel</button>}</div>
    </form>
  );
}
