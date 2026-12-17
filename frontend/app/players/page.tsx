"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import PriceTick from "@/components/PriceTick";
import Shirt from "@/components/Shirt";
import CylinderCarousel from "@/components/fx/CylinderCarousel";
import { Change, EmptyState, Figures, Page, PageHeader, Panel, Skeleton } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useClub } from "@/context/ClubContext";
import { apiUrl, errorText, formatPrice } from "@/lib/api";
import { MAX_PER_TEAM, POSITION_IDS, SQUAD_LIMITS, SQUAD_SIZE, countByPosition, getPositionLabel } from "@/lib/positions";
import { useSeen } from "@/lib/seen";
import { Player } from "@/types/player";

const PER_PAGE = 20;
const SORTS = {
  points: ["Most points", (a: Player, b: Player) => b.totalPoints - a.totalPoints],
  dear: ["Highest price", (a: Player, b: Player) => b.nowCost - a.nowCost],
  cheap: ["Lowest price", (a: Player, b: Player) => a.nowCost - b.nowCost],
  name: ["Name", (a: Player, b: Player) => a.name.localeCompare(b.name)],
} as const;
type SortKey = keyof typeof SORTS;
const EMPTY = { search: "", position: "", team: "", max: "", affordable: false, sort: "points" as SortKey };

export default function MarketPage() {
  const { token, demo, ready, authFetch } = useAuth();
  const { state, reload } = useClub();
  const [players, setPlayers] = useState<Player[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [filters, setFilters] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const [buying, setBuying] = useState<number | null>(null);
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

  const set = (patch: Partial<typeof EMPTY>) => { setFilters((f) => ({ ...f, ...patch })); setPage(1); };

  const featured = useMemo(() => {
    if (!players) return [];
    const risers = movements ? players.filter((p) => (movements.get(p.id) ?? 0) > 0).sort((a, b) => movements.get(b.id)! - movements.get(a.id)! || b.totalPoints - a.totalPoints) : [];
    return (risers.length >= 8 ? risers : [...players].sort(SORTS.points[1])).slice(0, 12);
  }, [players, movements]);
  const showingRisers = Boolean(movements && featured.length && movements.get(featured[0].id)! > 0);

  const teams = useMemo(() => [...new Map(players?.map((p) => [p.team.id, p.team.name]))].sort((a, b) => a[1].localeCompare(b[1])), [players]);

  const { before: lastPrices } = useSeen("prices", useMemo(() => players && Object.fromEntries(players.map((p) => [p.id, Number(p.nowCost)])), [players]));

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
  ).sort(SORTS[filters.sort][1]);
  const pages = Math.max(1, Math.ceil(found.length / PER_PAGE));
  const current = Math.min(page, pages);

  async function buy(p: Player) {
    setBuying(p.id);
    setMessage(null);
    try {
      const res = await authFetch(apiUrl("/api/transfers/buy"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ playerId: p.id }) });
      if (!res.ok) return setMessage({ text: await errorText(res, "The signing didn't go through. Try again."), bad: true });
      await reload();
      setMessage({ text: `${p.name} signed for ${formatPrice(p.nowCost)}. He's on your bench.` });
    } catch {
      setMessage({ text: "The game server isn't answering. Try again in a moment.", bad: true });
    } finally {
      setBuying(null);
    }
  }

  const action = (p: Player) => {
    if (!token) return <Link href="/login" className="link whitespace-nowrap">Log in to sign</Link>;
    if (owned.has(p.id)) return <span className="font-semibold text-up">In your squad</span>;
    if (state.status === "noSquad") return <Link href="/" className="link whitespace-nowrap">Create a squad</Link>;
    const why = blocker(p);
    if (why) return <span className="whitespace-nowrap text-sm text-dim">{why}</span>;
    return <button className="btn btn-small" disabled={buying !== null || !club} onClick={() => buy(p)} aria-label={`Sign ${p.name} for ${formatPrice(p.nowCost)}`}>{buying === p.id ? "Signing" : "Sign"}</button>;
  };

  return (
    <Page>
      <PageHeader title="Market" aside={club && <Figures items={[{ label: "To spend", value: formatPrice(budget!) }, ...POSITION_IDS.map((id) => ({ label: getPositionLabel(id), value: <span className={counts[id] >= SQUAD_LIMITS[id] ? "text-dim" : ""}>{counts[id]}/{SQUAD_LIMITS[id]}</span> }))]} />}>
        Buy before a price rises, sell at today&apos;s price. You can own three players from any one club.
      </PageHeader>

      {featured.length >= 8 && (
        <section className="mb-6" aria-labelledby="featured">
          <h2 id="featured" className="text-center">{showingRisers ? "Biggest risers this week" : "Top of the points chart"}</h2>
          <CylinderCarousel items={featured} itemKey={(p) => p.id} label={showingRisers ? "Biggest risers this week" : "Players with the most points"} width={236} height={300} render={(p, front) => (
            <article className={`flex h-full flex-col items-center rounded-[10px] border bg-surface p-4 text-center ${front ? "border-turf" : "border-line"}`}>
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

      <section className="panel overflow-hidden">
        {found.length ? (
          <table className="data">
            <thead><tr><th>Player</th><th className="num">Price</th>{movements && <th className="max-md:hidden">This week</th>}<th className="num max-sm:hidden">Points</th><th className="num max-md:hidden">Goals</th><th className="num max-md:hidden">Assists</th><th><span className="sr-only">Action</span></th></tr></thead>
            <tbody>
              {found.slice((current - 1) * PER_PAGE, current * PER_PAGE).map((p) => (
                <tr key={p.id}>
                  <td className="w-full max-w-0"><span className="flex items-center gap-3"><Shirt club={p.team.shortName} size={34} /><span className="min-w-0"><span className="block truncate font-semibold">{p.name}</span><span className="block truncate text-sm text-dim">{getPositionLabel(p.positionId)}, {p.team.name}</span></span></span></td>
                  <td className="num font-display text-xl font-bold"><PriceTick id={p.id} value={p.nowCost} from={lastPrices?.[p.id]} /></td>
                  {movements && <td className="max-md:hidden">{movements.get(p.id) ? <Change value={movements.get(p.id)!} /> : null}</td>}
                  <td className="num max-sm:hidden">{p.totalPoints}</td><td className="num text-dim max-md:hidden">{p.goalsScored}</td><td className="num text-dim max-md:hidden">{p.assists}</td>
                  <td className="num">{action(p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="p-5"><EmptyState title="Nobody matches" action={<button className="btn btn-quiet" onClick={() => set(EMPTY)}>Clear filters</button>}>Try a higher price or another position.</EmptyState></div>}
      </section>
      {pages > 1 && <div className="mt-4 flex items-center justify-center gap-4"><button className="btn btn-quiet btn-small" disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</button><span className="text-dim">Page {current} of {pages}</span><button className="btn btn-quiet btn-small" disabled={current === pages} onClick={() => setPage(current + 1)}>Next</button></div>}
    </Page>
  );
}
