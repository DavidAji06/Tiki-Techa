"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useMySquad } from "@/lib/useMySquad";
import { apiUrl, formatPrice } from "@/lib/api";
import { SQUAD_SIZE, startingXIProblem } from "@/lib/positions";
import { Panel, SectionTitle, Stat, linkButtonBase, primaryLink, secondaryButton } from "@/components/ui";

type Health = { api: "UP" | "DOWN"; database: string } | null;

const STEPS = [
  { title: "Create a squad", body: "Every manager starts with £100m.", href: "/squad" },
  { title: "Buy 15 players", body: "2 GK, 5 DEF, 5 MID, 3 FWD — max 3 from one club.", href: "/players" },
  { title: "Pick your XI", body: "1 GK, 3–5 DEF, 2–5 MID, 1–3 FWD.", href: "/squad" },
  { title: "Play matches", body: "Challenge another manager or the AI.", href: "/matches" },
];

export default function Home() {
  const { token, username, ready } = useAuth();
  const { result } = useMySquad();
  const [health, setHealth] = useState<Health>(null);

  useEffect(() => {
    fetch(apiUrl("/api/health"))
      .then((res) => res.json())
      .then((data) => setHealth({ api: "UP", database: data.database ?? "UNKNOWN" }))
      .catch(() => setHealth({ api: "DOWN", database: "UNKNOWN" }));
  }, []);

  const squad = result?.data;
  const players = squad?.players ?? [];
  const starters = players.filter((p) => p.starting).map((p) => p.player.positionId);
  const xiReady = squad ? startingXIProblem(starters) === null : false;

  // which step the user is on: 0 = no squad, 1 = buying, 2 = picking XI, 3 = ready to play
  const step = !squad ? 0 : players.length < SQUAD_SIZE ? 1 : !xiReady ? 2 : 3;

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-12">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-pulse">Fantasy football · tactical simulation</p>
          <h1 className="mt-2 font-display text-4xl font-bold tracking-wide text-chalk">
            {ready && token && username ? `Welcome back, ${username}` : "Build a squad. Play the market."}
          </h1>
          <p className="mt-2 max-w-xl font-mono text-sm text-chalk-dim">
            Real Premier League players, a live transfer market, and simulated matches that move prices.
          </p>
        </div>
        {squad && (
          <div className="flex gap-8">
            <Stat value={`#${squad.squad.id}`} label="squad id" tone="chalk" />
            <Stat value={formatPrice(squad.squad.budgetRemaining)} label="budget" />
            <Stat value={`${players.length}/${SQUAD_SIZE}`} label="players" tone="chalk" />
          </div>
        )}
      </div>

      {ready && !token && (
        <div className="mt-8 flex gap-4">
          <Link href="/register" className={primaryLink}>Register</Link>
          <Link href="/login" className={`${secondaryButton} ${linkButtonBase}`}>Login</Link>
        </div>
      )}

      <div className="mt-12">
        <SectionTitle>{token ? "Your progress" : "How it works"}</SectionTitle>
        <ol className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => {
            const done = token && i < step;
            const current = token && i === step;
            return (
              <li key={s.title}>
                <Link href={s.href} className="block h-full">
                  <Panel className={`h-full transition-colors hover:border-pulse ${current ? "border-pulse" : ""}`}>
                    <div className="flex items-center justify-between font-mono text-xs">
                      <span className={current ? "text-pulse" : "text-chalk-dim"}>STEP {i + 1}</span>
                      {done && <span className="text-pulse">✓ done</span>}
                      {current && <span className="text-pulse">next →</span>}
                    </div>
                    <div className="mt-2 font-display text-lg font-bold text-chalk">{s.title}</div>
                    <p className="mt-1 font-mono text-xs text-chalk-dim">{s.body}</p>
                  </Panel>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>

      <p className="mt-16 font-mono text-xs text-chalk-dim">
        {health === null ? (
          "Checking services..."
        ) : (
          <>
            API <span className={health.api === "UP" ? "text-pulse" : "text-card-red"}>{health.api}</span>
            {" · "}DB{" "}
            <span className={health.database === "CONNECTED" ? "text-pulse" : "text-card-red"}>{health.database}</span>
          </>
        )}
      </p>
    </div>
  );
}
