"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { useMySquad } from "@/lib/useMySquad";
import { apiUrl, formatPrice } from "@/lib/api";
import {
  POSITION_IDS,
  SQUAD_LIMITS,
  SQUAD_SIZE,
  countByPosition,
  formation,
  getPositionLabel,
  startingXIProblem,
} from "@/lib/positions";
import {
  ErrorText,
  LoadingText,
  LoginPrompt,
  Notice,
  PageHeader,
  Stat,
  Tag,
  dangerButton,
  secondaryButton,
} from "@/components/ui";

export default function SquadPage() {
  const { token, ready, authFetch } = useAuth();
  const { result, reload } = useMySquad();

  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [sellStatus, setSellStatus] = useState<Record<number, string>>({});
  // null = no unsaved edits: the selection shown is the saved XI
  const [editedIds, setEditedIds] = useState<Set<number> | null>(null);
  const [lineupStatus, setLineupStatus] = useState<string | null>(null);
  const [savingLineup, setSavingLineup] = useState(false);

  async function handleCreateSquad() {
    setCreating(true);
    setCreateError(null);
    try {
      const response = await authFetch(apiUrl("/api/squads"), { method: "POST" });
      if (response.status === 401) return;
      // 409: the squad already exists (e.g. a double click), so just load it
      if (!response.ok && response.status !== 409) throw new Error("Failed to create squad");
      await reload();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Unknown error occurred");
    } finally {
      setCreating(false);
    }
  }

  async function handleSell(playerId: number, name: string, price: number) {
    if (!window.confirm(`Sell ${name} for ${formatPrice(price)}?`)) return;
    setSellStatus((prev) => ({ ...prev, [playerId]: "Selling..." }));
    try {
      const response = await authFetch(apiUrl("/api/transfers/sell"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerId }),
      });
      if (response.status === 401) return;
      const message = await response.text();
      if (!response.ok) {
        setSellStatus((prev) => ({ ...prev, [playerId]: message }));
        return;
      }
      setSellStatus((prev) => ({ ...prev, [playerId]: "Sold" }));
      setEditedIds((prev) => {
        if (!prev) return prev;
        const next = new Set(prev);
        next.delete(playerId);
        return next;
      });
      await reload();
    } catch {
      setSellStatus((prev) => ({ ...prev, [playerId]: "Something went wrong" }));
    }
  }

  if (ready && !token) return <LoginPrompt title="My Squad" action="view and manage your squad" />;
  if (!result) return <LoadingText>Loading squad...</LoadingText>;
  if (result.error) return <ErrorText>{result.error}</ErrorText>;

  if (result.notFound) {
    return (
      <div className="mx-auto max-w-5xl px-6 py-16">
        <h1 className="font-display text-3xl font-bold tracking-wide text-chalk">My Squad</h1>
        <p className="mt-3 font-mono text-sm text-chalk-dim">
          No squad yet. Create one to get £100m to spend on 15 players.
        </p>
        <button onClick={handleCreateSquad} disabled={creating} className="mt-6">
          {creating ? "Creating..." : "Create Squad"}
        </button>
        {createError && <p className="mt-3 font-mono text-sm text-card-red">{createError}</p>}
      </div>
    );
  }

  if (!result.data) return null;

  const { squad, players } = result.data;
  const savedIds = new Set(players.filter((p) => p.starting).map((p) => p.player.id));
  const selectedIds = editedIds ?? savedIds;
  const dirty = editedIds !== null;

  const positionOf = new Map(players.map((p) => [p.player.id, p.player.positionId]));
  const selectedPositions = [...selectedIds].map((id) => positionOf.get(id)).filter((p): p is number => p !== undefined);
  const savedPositions = [...savedIds].map((id) => positionOf.get(id)!);
  const selectionProblem = startingXIProblem(selectedPositions);
  const savedProblem = startingXIProblem(savedPositions);

  const squadCounts = countByPosition(players.map((p) => p.player.positionId));
  const squadValue = players.reduce((sum, p) => sum + Number(p.player.nowCost), 0);
  const sorted = [...players].sort(
    (a, b) => a.player.positionId - b.player.positionId || Number(b.player.nowCost) - Number(a.player.nowCost)
  );

  function toggleSelected(playerId: number) {
    setLineupStatus(null);
    const next = new Set(selectedIds);
    if (next.has(playerId)) {
      next.delete(playerId);
    } else {
      next.add(playerId);
    }
    setEditedIds(next);
  }

  async function handleSaveLineup() {
    setSavingLineup(true);
    setLineupStatus(null);
    try {
      const response = await authFetch(apiUrl("/api/squads/lineup"), {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ startingPlayerIds: Array.from(selectedIds) }),
      });
      if (response.status === 401) return;
      const message = await response.text();
      if (!response.ok) {
        setLineupStatus(message);
        return;
      }
      setLineupStatus("Lineup saved");
      setEditedIds(null);
      await reload();
    } catch {
      setLineupStatus("Something went wrong");
    } finally {
      setSavingLineup(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-12">
      <PageHeader
        title="My Squad"
        subtitle={<>Squad #{squad.id} · share this ID so other managers can challenge you</>}
      >
        <Stat value={`${players.length}/${SQUAD_SIZE}`} label="players" tone="chalk" />
        <Stat value={formatPrice(squadValue)} label="squad value" tone="chalk" />
        <Stat value={formatPrice(squad.budgetRemaining)} label="budget remaining" />
      </PageHeader>

      <div className="mt-6 flex flex-wrap items-center gap-3 font-mono text-xs text-chalk-dim">
        {POSITION_IDS.map((id) => (
          <Tag key={id} tone={squadCounts[id] >= SQUAD_LIMITS[id] ? "pulse" : "dim"}>
            {getPositionLabel(id)} {squadCounts[id]}/{SQUAD_LIMITS[id]}
          </Tag>
        ))}
        {players.length < SQUAD_SIZE && (
          <Link href="/players" className="text-pulse underline">
            Buy {SQUAD_SIZE - players.length} more →
          </Link>
        )}
      </div>

      {players.length > 0 && savedProblem && !dirty && (
        <div className="mt-6">
          <Notice tone="warn">
            Your saved starting XI isn&apos;t valid ({savedProblem.toLowerCase()}), so you can&apos;t play matches yet.
            Tick your starters below and save.
          </Notice>
        </div>
      )}

      {players.length === 0 ? (
        <div className="mt-10">
          <Notice>
            Your squad is empty. Head to the <Link href="/players" className="text-pulse underline">transfer market</Link> to
            sign 2 GK, 5 DEF, 5 MID and 3 FWD.
          </Notice>
        </div>
      ) : (
        <>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border border-pulse/30 bg-pitch-panel px-5 py-4">
            <div className="font-mono text-sm">
              <span className={selectionProblem ? "text-chalk-dim" : "text-pulse"}>
                {selectedIds.size} / 11 starters · {formation(selectedPositions)}
              </span>
              <div className={`mt-1 text-xs ${selectionProblem ? "text-card-red" : "text-chalk-dim"}`}>
                {selectionProblem ?? (dirty ? "Valid lineup — unsaved changes" : "Valid lineup — saved")}
              </div>
            </div>
            <div className="flex gap-3">
              {dirty && (
                <button onClick={() => { setEditedIds(null); setLineupStatus(null); }} className={secondaryButton}>
                  Reset
                </button>
              )}
              <button onClick={handleSaveLineup} disabled={!dirty || selectionProblem !== null || savingLineup}>
                {savingLineup ? "Saving..." : "Save Lineup"}
              </button>
            </div>
          </div>
          {lineupStatus && <p className="mt-2 font-mono text-sm text-chalk-dim">{lineupStatus}</p>}

          <table className="mt-6">
            <thead>
              <tr>
                <th>XI</th>
                <th>Name</th>
                <th>Club</th>
                <th>Position</th>
                <th>Bought</th>
                <th>Value now</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((entry) => {
                const change = Number(entry.player.nowCost) - Number(entry.purchasePrice);
                const selected = selectedIds.has(entry.player.id);
                return (
                  <tr key={entry.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleSelected(entry.player.id)}
                        className="accent-pulse"
                        aria-label={`Start ${entry.player.name}`}
                      />
                    </td>
                    <td className="text-chalk">{entry.player.name}</td>
                    <td className="text-chalk-dim">{entry.player.team.name}</td>
                    <td><Tag>{getPositionLabel(entry.player.positionId)}</Tag></td>
                    <td className="font-mono text-chalk-dim">{formatPrice(entry.purchasePrice)}</td>
                    <td className="font-mono">
                      <span className="text-chalk">{formatPrice(entry.player.nowCost)}</span>
                      {change !== 0 && (
                        <span className={`ml-2 text-xs ${change > 0 ? "text-pulse" : "text-card-red"}`}>
                          {change > 0 ? "▲" : "▼"} {Math.abs(change).toFixed(1)}
                        </span>
                      )}
                    </td>
                    <td className="font-mono text-xs">
                      {selected ? <span className="text-pulse">Starting</span> : <span className="text-chalk-dim">Bench</span>}
                    </td>
                    <td className="text-right">
                      <button
                        onClick={() => handleSell(entry.player.id, entry.player.name, Number(entry.player.nowCost))}
                        className={`${dangerButton} px-3 py-1 text-xs`}
                      >
                        Sell
                      </button>
                      {sellStatus[entry.player.id] && (
                        <div className="mt-1 font-mono text-xs text-chalk-dim">{sellStatus[entry.player.id]}</div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
