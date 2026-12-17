"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import { useAuth } from "@/context/AuthContext";
import { useClub } from "@/context/ClubContext";
import { apiUrl, errorText } from "@/lib/api";
import { MATCH_TYPES, PLANS } from "@/lib/matchTypes";
import { LeagueFixture } from "@/types/league";
import { Match, MatchType, Plan } from "@/types/match";

/** The name and icon of one kind of league match, always in its own colour. `short` leaves out the word Match. */
export function TypeTag({ type, large = false, short = false }: { type: MatchType; large?: boolean; short?: boolean }) {
  return (
    <span data-kind={type} className={`kind inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap font-bold ${large ? "font-display text-3xl" : ""}`}>
      <Icon name={MATCH_TYPES[type].icon} size={large ? 26 : 15} />{short ? <><span aria-hidden="true">{MATCH_TYPES[type].name.split(" ")[0]}</span><span className="sr-only">{MATCH_TYPES[type].name}</span></> : MATCH_TYPES[type].name}
    </span>
  );
}

/** What sort of match this was. */
export function Kind({ match }: { match: Pick<Match, "type" | "league"> }) {
  if (match.type) return <span data-kind={match.type} className="kind-chip inline-flex items-center gap-1.5 whitespace-nowrap rounded px-2 py-0.5 text-sm font-semibold"><Icon name={MATCH_TYPES[match.type].icon} size={13} />{MATCH_TYPES[match.type].name}</span>;
  return <span className={`whitespace-nowrap rounded bg-raised px-2 py-0.5 text-sm font-semibold ${match.league ? "text-turf" : "text-dim"}`}>{match.league ? "League" : "Friendly"}</span>;
}

/** What decides this kind of match, and what doesn't. */
export function WhatCounts({ type }: { type: MatchType }) {
  return (
    <div data-kind={type}>
      <ul className="grid gap-1.5">
        {[...MATCH_TYPES[type].counts, "Your captain counts a quarter extra"].map((c) => <li key={c} className="flex gap-2.5"><Icon name="check" size={14} className="kind mt-1" />{c}</li>)}
      </ul>
      <p className="mt-3 text-dim">{MATCH_TYPES[type].ignored}</p>
    </div>
  );
}

export function AiTag() {
  return <span className="shrink-0 rounded border border-line px-1 text-xs font-semibold text-dim" title="An AI manager, until a real one takes over">AI</span>;
}

/** Picks my game plan for a match. Saved straight away; the opponent never sees it before the match. */
export function PlanPicker({ fixture, onSaved }: { fixture: LeagueFixture; onSaved?: (plan: Plan) => void }) {
  const { authFetch } = useAuth();
  const { reload } = useClub();
  const [picked, setPicked] = useState<Plan | null>(null); // until the club has been reloaded
  const [error, setError] = useState<string | null>(null);
  const plan = picked ?? fixture.plan;

  async function choose(next: Plan) {
    setPicked(next);
    setError(null);
    try {
      const res = await authFetch(apiUrl(`/api/league/fixtures/${fixture.id}/plan`), { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan: next }) });
      if (!res.ok) throw new Error(await errorText(res, "Your game plan couldn't be saved. Try again."));
      onSaved?.(next);
      await reload();
    } catch (err) {
      setError(err instanceof TypeError ? "The game server isn't answering. Try again in a moment." : (err as Error).message);
    }
    setPicked(null);
  }

  if (fixture.locked) return <p className="text-dim">Game plan: <strong className="text-ink">{PLANS[plan].name}</strong></p>;
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm text-dim">Game plan, hidden from your opponent</legend>
      <div className="grid grid-cols-3 overflow-hidden rounded-md border border-chalk">
        {(Object.keys(PLANS) as Plan[]).map((p) => (
          <label key={p} className={`flex min-h-11 cursor-pointer items-center justify-center border-l border-chalk px-1 text-center font-semibold first:border-l-0 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-turf ${p === plan ? "bg-turf text-on-turf" : "hover:bg-raised"}`}>
            <input type="radio" name={`plan-${fixture.id}`} className="sr-only" checked={p === plan} onChange={() => choose(p)} />{PLANS[p].name}
          </label>
        ))}
      </div>
      <p className="mt-1.5 text-sm text-dim">{PLANS[plan].effect}</p>
      {error && <p role="alert" className="mt-1.5 text-sm text-down">{error}</p>}
    </fieldset>
  );
}
