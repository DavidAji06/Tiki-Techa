"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { apiUrl, formatPrice } from "@/lib/api";
import { getPositionLabel } from "@/lib/positions";
import { Transaction } from "@/types/transaction";
import { ErrorText, FieldLabel, LoadingText, LoginPrompt, PageHeader, Stat, Tag } from "@/components/ui";

type TypeFilter = "" | "BUY" | "SELL";

export default function TransfersPage() {
  const { token, ready, authFetch } = useAuth();
  // results remember which token they were loaded for, so a previous user's history is never shown
  const [loaded, setLoaded] = useState<{ token: string; rows: Transaction[] | null; error: string | null } | null>(null);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("");

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    authFetch(apiUrl("/api/transfers"))
      .then(async (response) => {
        if (cancelled || response.status === 401) return;
        if (!response.ok) throw new Error("Failed to load transfers");
        const rows: Transaction[] = await response.json();
        if (!cancelled) setLoaded({ token, rows, error: null });
      })
      .catch((err) => {
        if (!cancelled) setLoaded({ token, rows: null, error: err instanceof Error ? err.message : "Could not reach the server" });
      });
    return () => {
      cancelled = true;
    };
  }, [token, authFetch]);

  if (ready && !token) return <LoginPrompt title="Transfers" action="see your transfer history" />;
  const current = loaded && loaded.token === token ? loaded : null;
  if (!current) return <LoadingText>Loading transfers...</LoadingText>;
  if (current.error || !current.rows) return <ErrorText>{current.error}</ErrorText>;

  const rows = [...current.rows].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  const shown = typeFilter ? rows.filter((t) => t.type === typeFilter) : rows;
  const spent = rows.filter((t) => t.type === "BUY").reduce((sum, t) => sum + Number(t.price), 0);
  const received = rows.filter((t) => t.type === "SELL").reduce((sum, t) => sum + Number(t.price), 0);

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-12">
      <PageHeader title="Transfers" subtitle={`${rows.length} transfers`}>
        <Stat value={formatPrice(spent)} label="spent on signings" tone="chalk" />
        <Stat value={formatPrice(received)} label="received from sales" />
      </PageHeader>

      <div className="mt-8 flex flex-col gap-1">
        <FieldLabel htmlFor="type">Type</FieldLabel>
        <select id="type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as TypeFilter)} className="w-40">
          <option value="">All</option>
          <option value="BUY">Buys</option>
          <option value="SELL">Sales</option>
        </select>
      </div>

      <table className="mt-6">
        <thead>
          <tr>
            <th>Date</th>
            <th>Type</th>
            <th>Player</th>
            <th>Club</th>
            <th>Position</th>
            <th>Price</th>
          </tr>
        </thead>
        <tbody>
          {shown.length === 0 && (
            <tr>
              <td colSpan={6} className="py-6 text-center font-mono text-sm text-chalk-dim">No transfers yet.</td>
            </tr>
          )}
          {shown.map((t) => (
            <tr key={t.id}>
              <td className="font-mono text-xs text-chalk-dim">{new Date(t.timestamp).toLocaleString()}</td>
              <td><Tag tone={t.type === "BUY" ? "pulse" : "red"}>{t.type}</Tag></td>
              <td className="text-chalk">{t.player.name}</td>
              <td className="text-chalk-dim">{t.player.team.name}</td>
              <td><Tag>{getPositionLabel(t.player.positionId)}</Tag></td>
              <td className="font-mono text-chalk">{formatPrice(t.price)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
