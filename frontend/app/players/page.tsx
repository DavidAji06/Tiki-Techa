"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { CardMarks, surname } from "@/components/Pitch";
import PlayerDetails, { profit } from "@/components/PlayerDetails";
import PriceTick from "@/components/PriceTick";
import Shirt from "@/components/Shirt";
import SquadSlots from "@/components/SquadSlots";
import CylinderCarousel from "@/components/fx/CylinderCarousel";
import { Change, EmptyState, Figures, Page, PageHeader, Panel, Skeleton } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useClub } from "@/context/ClubContext";
import { apiUrl, errorText, formatChange, formatPrice } from "@/lib/api";
import { leave, prepareFlight } from "@/lib/flight";
import { inForm } from "@/lib/form";
import { MAX_PER_TEAM, POSITION_IDS, SQUAD_LIMITS, SQUAD_SIZE, countByPosition, getPositionLabel } from "@/lib/positions";
import { useSeen } from "@/lib/seen";
import { Player, PlayerForm, PlayerGameweek } from "@/types/player";

const PER_PAGE = 24;
const BARGAINS = 40;
const SORTS = {
  points: ["Most points", (a: Player, b: Player) => b.totalPoints - a.totalPoints],
  dear: ["Highest price", (a: Player, b: Player) => b.nowCost - a.nowCost],
  cheap: ["Lowest price", (a: Player, b: Player) => a.nowCost - b.nowCost],
  name: ["Name", (a: Player, b: Player) => a.name.localeCompare(b.name)],
} as const;
const value = (p: Player) => p.totalPoints / Number(p.nowCost);
type SortKey = keyof typeof SORTS;
const GROUPS = { all: "Everyone", form: "In form", bargains: "Bargains", rising: "Price rising" };
type Group = keyof typeof GROUPS;
const GROUP_HINT: Record<Group, string> = {
  all: "", form: "Five or more points a week lately.", bargains: "The most season points for every £1m.", rising: "Dearer than a week ago, biggest rise first.",
};
const EMPTY = { search: "", position: "", team: "", max: "", affordable: false, group: "all" as Group, sort: "points" as SortKey };

export default function MarketPage() {
  const { token, demo, ready, authFetch } = useAuth();
  const { state, reload } = useClub();
  const [players, setPlayers] = useState<Player[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [filters, setFilters] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<Map<number, PlayerForm>>(new Map());
  const [weeks, setWeeks] = useState<{ id: number; rows: PlayerGameweek[] } | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null); // the player being sold, until it's confirmed
  const [arrived, setArrived] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const wall = useRef<HTMLElement>(null);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);

  const club = state.status === "ready" ? state.club : null;
  const movements = club?.movements ?? null;
  // prices are fetched again whenever the price log shows that something moved
  const pulse = movements ? JSON.stringify([...movements]) : "";
  const loading = state.status === "loading";

  useEffect(() => {
    if (!ready || loading) return;
    let cancelled = false;
    // public endpoint: visitors can browse, so a plain fetch is enough outside the demo
    (demo ? authFetch(apiUrl("/api/players")) : fetch(apiUrl("/api/players")))
      .then((res) => { if (!res.ok) throw new Error(); return res.json(); })
      .then((data) => { if (!cancelled) { setPlayers(data); setFailed(false); } })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [ready, loading, demo, authFetch, attempt, pulse]);

  // the extras below are only for show, so if they can't be loaded the market works without them
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    (demo ? authFetch(apiUrl("/api/players/form")) : fetch(apiUrl("/api/players/form")))
      .then((res) => (res.ok ? res.json() : [])).then((rows: PlayerForm[]) => { if (!cancelled) setForm(new Map(rows.map((f) => [f.playerId, f]))); }).catch(() => {});
    return () => { cancelled = true; };
  }, [ready, demo, authFetch]);

  useEffect(() => {
    if (selected === null) return;
    let cancelled = false;
    const url = apiUrl(`/api/players/gameweeks?ids=${selected}`);
    (demo ? authFetch(url) : fetch(url))
      .then((res) => (res.ok ? res.json() : [])).then((rows) => { if (!cancelled) setWeeks({ id: selected, rows }); }).catch(() => {});
    const close = (e: KeyboardEvent) => { if (e.key === "Escape") setSelected(null); };
    window.addEventListener("keydown", close);
    return () => { cancelled = true; window.removeEventListener("keydown", close); };
  }, [selected, demo, authFetch]);

  const set = (patch: Partial<typeof EMPTY>) => { setFilters((f) => ({ ...f, ...patch })); setPage(1); };

  const featured = useMemo(() => {
    if (!players) return [];
    const risers = movements ? players.filter((p) => (movements.get(p.id) ?? 0) > 0).sort((a, b) => movements.get(b.id)! - movements.get(a.id)! || b.totalPoints - a.totalPoints) : [];
    return (risers.length >= 8 ? risers : [...players].sort(SORTS.points[1])).slice(0, 12);
  }, [players, movements]);
  const showingRisers = Boolean(movements && featured.length && movements.get(featured[0].id)! > 0);

  const teams = useMemo(() => [...new Map(players?.map((p) => [p.team.id, p.team.name]))].sort((a, b) => a[1].localeCompare(b[1])), [players]);

  const { before: lastPrices } = useSeen("prices", useMemo(() => players && Object.fromEntries(players.map((p) => [p.id, Number(p.nowCost)])), [players]));
  const { before: lastBudget } = useSeen("budget", club ? Number(club.squad.budgetRemaining) : null);
  const bargains = useMemo(() => new Set([...(players ?? [])].sort((a, b) => value(b) - value(a)).slice(0, BARGAINS).map((p) => p.id)), [players]);

  if (failed && !players) return <Page><h1 className="mb-6">Market</h1><Panel><EmptyState title="The market couldn't be loaded" action={<button className="btn" onClick={() => setAttempt((a) => a + 1)}>Try again</button>}>The game server isn&apos;t answering. Check that the backend is running.</EmptyState></Panel></Page>;
  if (!players) return <Skeleton />;

  const owned = new Set(club?.players.map((p) => p.player.id));
  const budget = club ? Number(club.squad.budgetRemaining) : null;
  const counts = countByPosition(club?.players.map((p) => p.player.positionId) ?? []);

  /** Why this player can't be signed right now, or null if he can. */
  const blocker = (p: Player): string | null => {
    if (!club) return null;
    if (club.players.length >= SQUAD_SIZE) return "Squad full";
    if (counts[p.positionId] >= SQUAD_LIMITS[p.positionId]) return `No ${getPositionLabel(p.positionId)} space`;
    if (club.players.filter((x) => x.player.team.id === p.team.id).length >= MAX_PER_TEAM) return `${MAX_PER_TEAM} from ${p.team.shortName}`;
    if (Number(p.nowCost) > budget!) return "Over budget";
    return null;
  };

  const query = filters.search.trim().toLowerCase();
  const found = players.filter((p) =>
    (!query || p.name.toLowerCase().includes(query)) && (!filters.position || p.positionId === Number(filters.position)) && (!filters.team || p.team.id === Number(filters.team)) &&
    (!filters.max || Number(p.nowCost) <= Number(filters.max)) && (!filters.affordable || budget === null || Number(p.nowCost) <= budget)
    && (filters.group === "all" || (filters.group === "form" ? inForm(form.get(p.id)) : filters.group === "bargains" ? bargains.has(p.id) : (movements?.get(p.id) ?? 0) > 0))
  ).sort(filters.sort !== "points" || filters.group === "all" ? SORTS[filters.sort][1]
    : filters.group === "form" ? (a, b) => form.get(b.id)!.points - form.get(a.id)!.points
    : filters.group === "bargains" ? (a, b) => value(b) - value(a)
    : (a, b) => movements!.get(b.id)! - movements!.get(a.id)!);
  const pages = Math.max(1, Math.ceil(found.length / PER_PAGE));
  const current = Math.min(page, pages);

  async function deal(path: "buy" | "sell", p: Player, then: () => Promise<void>, failure: string) {
    setBusy(true);
    setMessage(null);
    setArrived(null);
    try {
      const res = await authFetch(apiUrl(`/api/transfers/${path}`), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ playerId: p.id }) });
      if (!res.ok) return setMessage({ text: await errorText(res, failure), bad: true });
      await then();
      setSelected(null);
    } catch {
      setMessage({ text: "The game server isn't answering. Try again in a moment.", bad: true });
    } finally {
      setBusy(false);
      setConfirming(null);
    }
  }
  /** Signs a player; the card he was signed from flies to his new place in the squad. */
  const buy = (p: Player, card: Element | null | undefined) => {
    const fly = prepareFlight(card);
    return deal("buy", p, async () => {
      setArrived(p.id);
      await reload();
      setMessage({ text: `${p.name} signed for ${formatPrice(p.nowCost)}. He's on your bench.` });
      requestAnimationFrame(() => requestAnimationFrame(() => fly(document.querySelector(`[data-slot="${p.id}"]`))));
    }, "The signing didn't go through. Try again.");
  };
  const sell = (id: number) => {
    const entry = club!.players.find((x) => x.player.id === id)!;
    return deal("sell", entry.player, async () => {
      await leave(document.querySelector(`[data-slot="${id}"]`));
      await reload();
      setMessage({ text: `${entry.player.name} sold for ${formatPrice(entry.player.nowCost)}.${entry.starting ? " He was in your XI, so pick a new starter on the Squad page." : ""}` });
    }, "The sale didn't go through. Try again.");
  };
  const pick = (id: number) => { setConfirming(null); setMessage(null); setSelected(selected === id ? null : id); };
  const showWall = () => wall.current?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });

  /** What can be done with a player: the big button in the side panel, or the small one on the carousel. */
  const action = (p: Player, big = false) => {
    const size = big ? "w-full" : "btn-small";
    if (!token) return <Link href="/login" className={`btn ${size}`}>Log in to sign</Link>;
    if (state.status === "noSquad") return <Link href="/" className={`btn ${size}`}>Create a squad</Link>;
    if (owned.has(p.id)) {
      if (!big) return <span className="font-semibold text-up">In your squad</span>;
      return confirming === p.id ? (
        <div className="rounded-md bg-raised p-3">
          <p>Sell {p.name} for {formatPrice(p.nowCost)}?</p>
          <div className="mt-3 flex gap-2"><button className="btn btn-danger btn-small" disabled={busy} onClick={() => sell(p.id)}>Sell player</button><button className="btn btn-quiet btn-small" disabled={busy} onClick={() => setConfirming(null)}>Keep</button></div>
        </div>
      ) : <button className="btn btn-danger w-full" disabled={busy} onClick={() => setConfirming(p.id)}>Sell for {formatPrice(p.nowCost)}</button>;
    }
    const why = blocker(p);
    if (why) return <span className={big ? "block rounded-md bg-raised p-3 text-center font-semibold" : "whitespace-nowrap text-sm text-dim"}>{why}</span>;
    return <button className={`btn ${size}`} disabled={busy || !club} onClick={(e) => buy(p, e.currentTarget.closest("[data-deal]")?.querySelector("[data-card]") ?? e.currentTarget.closest("[data-card]"))} aria-label={`Sign ${p.name} for ${formatPrice(p.nowCost)}`}>{big ? `Sign for ${formatPrice(p.nowCost)}` : "Sign"}</button>;
  };

  const pickedPlayer = players.find((p) => p.id === selected);
  const gain = club ? Math.round(club.players.reduce((n, x) => n + profit(x.player, x.purchasePrice), 0) * 10) / 10 : 0;

  return (
    <Page>
      <PageHeader title="Market" aside={club && <Figures items={[{ label: "To spend", value: <PriceTick id={0} value={budget!} from={lastBudget ?? undefined} /> }, { label: "Squad value", value: formatPrice(club.players.reduce((n, x) => n + Number(x.player.nowCost), 0)) }, { label: "Profit so far", value: <span className={gain > 0 ? "text-up" : gain < 0 ? "text-down" : ""}>{gain ? formatChange(gain) : formatPrice(0)}</span> }]} />}>
        Buy before a price rises, sell at today&apos;s price. You can own three players from any one club.
      </PageHeader>

      {club && (
        <section className="panel mb-6 px-3 py-4" aria-labelledby="yours">
          <div className="mb-2 flex items-baseline justify-between gap-4 px-2"><h2 id="yours">Your players</h2><span className="text-dim">{club.players.length} of {SQUAD_SIZE} places filled</span></div>
          <SquadSlots club={club} lastPrices={lastPrices} selected={selected} confirming={confirming} arrived={arrived} busy={busy}
            onPick={(id) => { pick(id); if (selected !== id && matchMedia("(min-width: 64rem)").matches) showWall(); }} onAskSell={setConfirming} onSell={sell}
            onFill={(id) => { set({ ...EMPTY, position: String(id), affordable: true }); setMessage(null); showWall(); }} />
        </section>
      )}

      {featured.length >= 8 && (
        <section className="mb-6" aria-labelledby="featured">
          <h2 id="featured" className="text-center">{showingRisers ? "Biggest risers this week" : "Top of the points chart"}</h2>
          <CylinderCarousel items={featured} itemKey={(p) => p.id} label={showingRisers ? "Biggest risers this week" : "Players with the most points"} width={236} height={300} render={(p, front) => (
            <article data-card data-pos={p.positionId} data-form={(front && inForm(form.get(p.id))) || undefined} className="pcard relative flex h-full flex-col items-center !p-4 text-center">
              <CardMarks positionId={p.positionId} captain={false} inForm={inForm(form.get(p.id))} />
              <Shirt club={p.team.shortName} size={92} />
              <h3 className="mt-3 line-clamp-2 text-2xl">{p.name}</h3>
              <p className="text-sm text-dim">{getPositionLabel(p.positionId)}, {p.team.name}</p>
              <p className="mt-2 flex items-baseline gap-2"><span className="font-display text-3xl font-bold">{formatPrice(p.nowCost)}</span>{showingRisers ? <Change value={movements!.get(p.id)!} /> : <span className="text-dim">{p.totalPoints} pts</span>}</p>
              <div className="mt-auto flex min-h-9 items-center">{action(p)}</div>
            </article>
          )} />
        </section>
      )}

      <p role="status" className={message ? `panel sticky top-2 z-20 mb-4 px-5 py-3 font-semibold ${message.bad ? "text-down" : "text-up"}` : "sr-only"}>{message?.text}</p>

      <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Show">
        {(Object.keys(GROUPS) as Group[]).filter((g) => (g !== "rising" || movements) && (g !== "form" || form.size)).map((g) => (
          <button key={g} aria-pressed={filters.group === g} className={`btn btn-small ${filters.group === g ? "" : "btn-quiet"}`} onClick={() => set({ group: g })}>{GROUPS[g]}</button>
        ))}
        <span className="text-sm text-dim">{GROUP_HINT[filters.group]}</span>
      </div>
      <form className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-[2fr_1fr_1.3fr_1fr_1.2fr]" onSubmit={(e) => e.preventDefault()} role="search">
        <label className="col-span-2 text-sm text-dim md:col-span-1">Find a player<input className="field mt-1 text-base" type="search" placeholder="Name" value={filters.search} onChange={(e) => set({ search: e.target.value })} /></label>
        <label className="text-sm text-dim">Position<select className="field mt-1 text-base" value={filters.position} onChange={(e) => set({ position: e.target.value })}><option value="">All</option>{POSITION_IDS.map((id) => <option key={id} value={id}>{getPositionLabel(id)}</option>)}</select></label>
        <label className="text-sm text-dim">Club<select className="field mt-1 text-base" value={filters.team} onChange={(e) => set({ team: e.target.value })}><option value="">All</option>{teams.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label className="text-sm text-dim">Most you&apos;ll pay (£m)<input className="field mt-1 text-base" type="number" min="0" step="0.5" placeholder="Any" value={filters.max} onChange={(e) => set({ max: e.target.value })} /></label>
        <label className="text-sm text-dim">Order by<select className="field mt-1 text-base" value={filters.sort} onChange={(e) => set({ sort: e.target.value as SortKey })}>{(Object.keys(SORTS) as SortKey[]).map((k) => <option key={k} value={k}>{SORTS[k][0]}</option>)}</select></label>
      </form>
      <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-2">
        <span className="text-dim">{found.length} {found.length === 1 ? "player" : "players"}</span>
        {club && <label className="flex min-h-9 items-center gap-2"><input type="checkbox" className="size-4 accent-turf" checked={filters.affordable} onChange={(e) => set({ affordable: e.target.checked })} />Only players I can afford</label>}
        <button className="link" onClick={() => set(EMPTY)}>Clear filters</button>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <section ref={wall} className="min-w-0 scroll-mt-4" aria-label="Players">
          {found.length ? (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.25rem,1fr))] gap-2.5">
              {found.slice((current - 1) * PER_PAGE, current * PER_PAGE).map((p) => (
                <li key={p.id}>
                  <button className="pcard relative flex w-full flex-col items-center text-center" data-pos={p.positionId} data-form={inForm(form.get(p.id)) || undefined} data-selected={selected === p.id || undefined}
                    aria-pressed={selected === p.id} onClick={() => pick(p.id)}
                    aria-label={[p.name, getPositionLabel(p.positionId), p.team.name, formatPrice(p.nowCost), `${p.totalPoints} points`, inForm(form.get(p.id)) && "in form", owned.has(p.id) && "in your squad"].filter(Boolean).join(", ")}>
                    <CardMarks positionId={p.positionId} captain={false} inForm={inForm(form.get(p.id))} />
                    <Shirt club={p.team.shortName} size={56} />
                    <span className="mt-1 max-w-full truncate px-1 font-semibold leading-5">{surname(p.name)}</span>
                    <span className={`text-sm leading-5 ${selected === p.id ? "" : "text-dim"}`}>{p.team.shortName}, {p.totalPoints} pts</span>
                    <span className="mt-1 font-display text-2xl font-bold leading-7"><PriceTick id={p.id} value={p.nowCost} from={lastPrices?.[p.id]} /></span>
                    <span className={`h-5 text-sm leading-5 ${selected === p.id ? "font-semibold" : ""}`}>{owned.has(p.id) ? <span className={selected === p.id ? "" : "font-semibold text-up"}>Yours</span> : movements?.get(p.id) ? <Change value={movements.get(p.id)!} className={selected === p.id ? "!text-on-turf" : ""} /> : null}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <Panel><EmptyState title="Nobody matches" action={<button className="btn btn-quiet" onClick={() => set(EMPTY)}>Clear filters</button>}>Try a higher price or another position.</EmptyState></Panel>}
          {pages > 1 && <div className="mt-4 flex items-center justify-center gap-4"><button className="btn btn-quiet btn-small" disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</button><span className="text-dim">Page {current} of {pages}</span><button className="btn btn-quiet btn-small" disabled={current === pages} onClick={() => setPage(current + 1)}>Next</button></div>}
        </section>
        {/* beside the cards on a wide screen, a sheet above the menu on a phone */}
        <aside aria-label="Selected player" className={`panel p-5 lg:sticky lg:top-4 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-16 max-lg:z-30 max-lg:max-h-[70dvh] max-lg:overflow-y-auto max-lg:rounded-b-none ${pickedPlayer ? "" : "max-lg:hidden"}`}>
          {pickedPlayer ? (
            <div key={pickedPlayer.id} className="feed-in" data-deal>
              <PlayerDetails player={pickedPlayer} paid={club?.players.find((x) => x.player.id === pickedPlayer.id)?.purchasePrice} weeks={weeks?.id === pickedPlayer.id ? weeks.rows : undefined} />
              <div className="sticky -bottom-5 mt-2 grid gap-2 bg-surface py-3 lg:pb-0">{action(pickedPlayer, true)}<button className="btn btn-quiet lg:hidden" onClick={() => setSelected(null)}>Close</button></div>
            </div>
          ) : <><h2>Pick a player</h2><p className="mt-2 text-dim">You&apos;ll see his numbers and recent points, and sign or sell him here.</p></>}
        </aside>
      </div>
    </Page>
  );
}
