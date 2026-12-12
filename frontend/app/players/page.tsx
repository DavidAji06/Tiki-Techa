"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Player } from "@/types/player";
import { POSITION_IDS, SQUAD_LIMITS, SQUAD_SIZE, countByPosition, getPositionLabel } from "@/lib/positions";
import { apiUrl, formatPrice } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { useMySquad } from "@/lib/useMySquad";
import { ErrorText, FieldLabel, LoadingText, Notice, PageHeader, Stat, Tag, secondaryButton } from "@/components/ui";

const PLAYERS_PER_PAGE = 20;

type SortKey = "points" | "costDesc" | "costAsc" | "name";

const SORTS: Record<SortKey, { label: string; compare: (a: Player, b: Player) => number }> = {
  points: { label: "Points (high–low)", compare: (a, b) => b.totalPoints - a.totalPoints },
  costDesc: { label: "Price (high–low)", compare: (a, b) => b.nowCost - a.nowCost },
  costAsc: { label: "Price (low–high)", compare: (a, b) => a.nowCost - b.nowCost },
  name: { label: "Name (A–Z)", compare: (a, b) => a.name.localeCompare(b.name) },
};

export default function PlayersPage() {
  const { token, authFetch } = useAuth();
  const { result: squadResult, reload: reloadSquad } = useMySquad();

  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [buyStatus, setBuyStatus] = useState<Record<number, string>>({});

  const [search, setSearch] = useState("");
  const [position, setPosition] = useState("");
  const [teamId, setTeamId] = useState("");
  const [maxCost, setMaxCost] = useState("");
  const [affordableOnly, setAffordableOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>("points");

  useEffect(() => {
    async function fetchPlayers() {
      try {
        const response = await fetch(apiUrl("/api/players"));
        if (!response.ok) {
          throw new Error(`Backend responded with status ${response.status}`);
        }
        const data: Player[] = await response.json();
        setPlayers(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unknown error occurred");
      } finally {
        setLoading(false);
      }
    }

    fetchPlayers();
  }, []);

  const squad = squadResult?.data ?? null;
  const ownedIds = useMemo(() => new Set(squad?.players.map((p) => p.player.id) ?? []), [squad]);
  const budget = squad ? Number(squad.squad.budgetRemaining) : null;
  const positionCounts = countByPosition(squad?.players.map((p) => p.player.positionId) ?? []);

  const teams = useMemo(() => {
    const byId = new Map<number, string>();
    for (const p of players) byId.set(p.team.id, p.team.name);
    return [...byId.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [players]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const max = maxCost === "" ? null : Number(maxCost);
    return players
      .filter((p) => !query || p.name.toLowerCase().includes(query))
      .filter((p) => !position || p.positionId === Number(position))
      .filter((p) => !teamId || p.team.id === Number(teamId))
      .filter((p) => max === null || Number(p.nowCost) <= max)
      .filter((p) => !affordableOnly || budget === null || Number(p.nowCost) <= budget)
      .sort(SORTS[sort].compare);
  }, [players, search, position, teamId, maxCost, affordableOnly, budget, sort]);

  // every filter change goes back to page 1
  function onFilter<T>(setter: (value: T) => void) {
    return (value: T) => {
      setter(value);
      setCurrentPage(1);
    };
  }

  function clearFilters() {
    setSearch("");
    setPosition("");
    setTeamId("");
    setMaxCost("");
    setAffordableOnly(false);
    setCurrentPage(1);
  }

  async function handleBuy(playerId: number) {
    if (!token) {
      setBuyStatus((prev) => ({ ...prev, [playerId]: "Log in to buy players" }));
      return;
    }

    setBuyStatus((prev) => ({ ...prev, [playerId]: "Buying..." }));

    try {
      const response = await authFetch(apiUrl("/api/transfers/buy"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId }),
      });
      if (response.status === 401) return;

      const message = await response.text();

      if (!response.ok) {
        setBuyStatus((prev) => ({ ...prev, [playerId]: message }));
        return;
      }

      setBuyStatus((prev) => ({ ...prev, [playerId]: "Bought — added to bench" }));
      await reloadSquad();
    } catch {
      setBuyStatus((prev) => ({ ...prev, [playerId]: "Something went wrong" }));
    }
  }

  if (loading) return <LoadingText>Loading players...</LoadingText>;
  if (error) return <ErrorText>{error}</ErrorText>;

  const totalPages = Math.max(1, Math.ceil(filtered.length / PLAYERS_PER_PAGE));
  const page = Math.min(currentPage, totalPages);
  const startIndex = (page - 1) * PLAYERS_PER_PAGE;
  const currentPlayers = filtered.slice(startIndex, startIndex + PLAYERS_PER_PAGE);
  const squadFull = squad !== null && squad.players.length >= SQUAD_SIZE;

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-12">
      <PageHeader
        title="Players"
        subtitle={`${filtered.length} of ${players.length} players shown`}
      >
        {squad && (
          <>
            <Stat value={`${squad.players.length}/${SQUAD_SIZE}`} label="in your squad" tone="chalk" />
            <Stat value={formatPrice(budget ?? 0)} label="budget remaining" />
          </>
        )}
      </PageHeader>

      {token && squadResult?.notFound && (
        <div className="mt-6">
          <Notice tone="warn">
            You don&apos;t have a squad yet. <Link href="/squad" className="text-pulse underline">Create one</Link> before buying players.
          </Notice>
        </div>
      )}
      {!token && (
        <div className="mt-6">
          <Notice>
            Browsing as a guest. <Link href="/login" className="text-pulse underline">Log in</Link> to buy players.
          </Notice>
        </div>
      )}

      {squad && (
        <div className="mt-6 flex flex-wrap items-center gap-3 font-mono text-xs text-chalk-dim">
          <span>Squad needs:</span>
          {POSITION_IDS.map((id) => (
            <Tag key={id} tone={positionCounts[id] >= SQUAD_LIMITS[id] ? "pulse" : "dim"}>
              {getPositionLabel(id)} {positionCounts[id]}/{SQUAD_LIMITS[id]}
            </Tag>
          ))}
          <span>· max 3 per club · new signings join the bench</span>
        </div>
      )}

      <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-6">
        <div className="col-span-2 flex flex-col gap-1">
          <FieldLabel htmlFor="search">Search</FieldLabel>
          <input id="search" type="text" placeholder="Player name" value={search}
            onChange={(e) => onFilter(setSearch)(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1">
          <FieldLabel htmlFor="position">Position</FieldLabel>
          <select id="position" value={position} onChange={(e) => onFilter(setPosition)(e.target.value)}>
            <option value="">All</option>
            {POSITION_IDS.map((id) => (
              <option key={id} value={id}>{getPositionLabel(id)}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <FieldLabel htmlFor="team">Club</FieldLabel>
          <select id="team" value={teamId} onChange={(e) => onFilter(setTeamId)(e.target.value)}>
            <option value="">All</option>
            {teams.map(([id, name]) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <FieldLabel htmlFor="maxCost">Max price (£m)</FieldLabel>
          <input id="maxCost" type="number" min="0" step="0.5" placeholder="Any" value={maxCost}
            onChange={(e) => onFilter(setMaxCost)(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1">
          <FieldLabel htmlFor="sort">Sort</FieldLabel>
          <select id="sort" value={sort} onChange={(e) => onFilter(setSort)(e.target.value as SortKey)}>
            {(Object.keys(SORTS) as SortKey[]).map((key) => (
              <option key={key} value={key}>{SORTS[key].label}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-6 font-mono text-xs text-chalk-dim">
        {squad && (
          <label className="flex items-center gap-2">
            <input type="checkbox" className="accent-pulse" checked={affordableOnly}
              onChange={(e) => onFilter(setAffordableOnly)(e.target.checked)} />
            Only players I can afford
          </label>
        )}
        <button onClick={clearFilters} className={`${secondaryButton} px-3 py-1 text-xs`}>Clear filters</button>
      </div>

      <table className="mt-6">
        <thead>
          <tr>
            <th>Name</th>
            <th>Club</th>
            <th>Position</th>
            <th>Price</th>
            <th>Points</th>
            <th>Goals</th>
            <th>Assists</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {currentPlayers.length === 0 && (
            <tr>
              <td colSpan={8} className="py-6 text-center font-mono text-sm text-chalk-dim">No players match these filters.</td>
            </tr>
          )}
          {currentPlayers.map((player) => {
            const owned = ownedIds.has(player.id);
            const tooExpensive = budget !== null && Number(player.nowCost) > budget;
            return (
              <tr key={player.id}>
                <td className="text-chalk">{player.name}</td>
                <td className="text-chalk-dim">{player.team.name}</td>
                <td><Tag>{getPositionLabel(player.positionId)}</Tag></td>
                <td className="font-mono text-pulse">{formatPrice(player.nowCost)}</td>
                <td className="font-mono text-chalk-dim">{player.totalPoints}</td>
                <td className="font-mono text-chalk-dim">{player.goalsScored}</td>
                <td className="font-mono text-chalk-dim">{player.assists}</td>
                <td className="text-right">
                  {owned ? (
                    <Tag tone="pulse">In squad</Tag>
                  ) : (
                    <button
                      onClick={() => handleBuy(player.id)}
                      disabled={Boolean(token) && (squadFull || tooExpensive || squadResult?.notFound)}
                      title={squadFull ? "Your squad is full" : tooExpensive ? "Not enough budget" : undefined}
                      className="px-3 py-1 text-xs"
                    >
                      Buy
                    </button>
                  )}
                  {buyStatus[player.id] && (
                    <div className="mt-1 font-mono text-xs text-chalk-dim">{buyStatus[player.id]}</div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="mt-6 flex items-center gap-4">
        <button onClick={() => setCurrentPage(Math.max(1, page - 1))} disabled={page === 1}>
          Prev
        </button>
        <span className="font-mono text-sm text-chalk-dim">
          Page {page} / {totalPages}
        </span>
        <button onClick={() => setCurrentPage(Math.min(totalPages, page + 1))} disabled={page === totalPages}>
          Next
        </button>
      </div>
    </div>
  );
}
