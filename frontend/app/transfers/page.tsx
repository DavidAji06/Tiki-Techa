"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ClubGate from "@/components/ClubGate";
import Shirt from "@/components/Shirt";
import { EmptyState, Figures, Page, PageHeader, Panel, Skeleton } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { apiUrl, formatPrice } from "@/lib/api";
import { getPositionLabel } from "@/lib/positions";
import { Transaction } from "@/types/transaction";

export default function TransfersPage() {
  return <ClubGate title="My transfers">{() => <Transfers />}</ClubGate>;
}

function Transfers() {
  const { authFetch } = useAuth();
  const [rows, setRows] = useState<Transaction[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [type, setType] = useState<"" | "BUY" | "SELL">("");

  useEffect(() => {
    let cancelled = false;
    authFetch(apiUrl("/api/transfers"))
      .then((res) => { if (!res.ok) throw new Error(); return res.json(); })
      .then((data: Transaction[]) => { if (!cancelled) { setRows([...data].sort((a, b) => b.timestamp.localeCompare(a.timestamp))); setFailed(false); } })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [authFetch, attempt]);

  if (failed) return <Page><h1 className="mb-6">My transfers</h1><Panel><EmptyState title="Your transfers couldn't be loaded" action={<button className="btn" onClick={() => setAttempt((a) => a + 1)}>Try again</button>}>The game server isn&apos;t answering.</EmptyState></Panel></Page>;
  if (!rows) return <Skeleton />;
  const total = (t: string) => rows.filter((r) => r.type === t).reduce((n, r) => n + Number(r.price), 0);
  const shown = type ? rows.filter((r) => r.type === type) : rows;

  return (
    <Page>
      <PageHeader title="My transfers" aside={<Figures items={[{ label: "Spent", value: formatPrice(total("BUY")) }, { label: "Received", value: formatPrice(total("SELL")) }]} />}>Every player you&apos;ve signed and sold, newest first.</PageHeader>
      {rows.length ? (
        <>
          <div className="mb-4 flex gap-2" role="group" aria-label="Show">
            {([["", "All"], ["BUY", "Signed"], ["SELL", "Sold"]] as const).map(([v, label]) => <button key={v} aria-pressed={type === v} className={`btn btn-small ${type === v ? "" : "btn-quiet"}`} onClick={() => setType(v)}>{label}</button>)}
          </div>
          <section className="panel overflow-hidden">
            <table className="data">
              <thead><tr><th>Player</th><th>Deal</th><th className="max-sm:hidden">Date</th><th className="num">Price</th></tr></thead>
              <tbody>
                {shown.map((t) => (
                  <tr key={t.id}>
                    <td className="w-1/2 max-w-0"><span className="flex items-center gap-3"><Shirt club={t.player.team.shortName} size={34} /><span className="min-w-0"><span className="block truncate font-semibold">{t.player.name}</span><span className="block truncate text-sm text-dim">{getPositionLabel(t.player.positionId)}, {t.player.team.name}</span></span></span></td>
                    <td className={`font-semibold ${t.type === "SELL" ? "text-up" : ""}`}>{t.type === "BUY" ? "Signed" : "Sold"}</td>
                    <td className="whitespace-nowrap text-dim max-sm:hidden">{new Date(t.timestamp).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
                    <td className="num font-display text-xl font-bold">{formatPrice(t.price)}</td>
                  </tr>
                ))}
                {!shown.length && <tr><td colSpan={4} className="text-dim">You haven&apos;t {type === "SELL" ? "sold" : "signed"} anyone yet.</td></tr>}
              </tbody>
            </table>
          </section>
        </>
      ) : <Panel><EmptyState title="No deals yet" action={<Link href="/players" className="btn">Open the market</Link>}>Your signings and sales will be listed here.</EmptyState></Panel>}
    </Page>
  );
}
