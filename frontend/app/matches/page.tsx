"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BenchmarkResult, Match, MatchEvent } from "@/types/match";
import { SquadSummary } from "@/types/squad";
import { useAuth } from "@/context/AuthContext";
import { useMySquad } from "@/lib/useMySquad";
import { apiUrl } from "@/lib/api";
import {
  FieldLabel,
  LoadingText,
  LoginPrompt,
  NoSquadPrompt,
  Notice,
  PageHeader,
  Panel,
  SectionTitle,
  Tag,
  secondaryButton,
} from "@/components/ui";

type AuthFetch = (input: string, init?: RequestInit) => Promise<Response>;

interface Lists {
  squads: SquadSummary[];
  history: Match[];
}

async function loadLists(authFetch: AuthFetch): Promise<Lists> {
  const [squadsRes, historyRes] = await Promise.all([
    authFetch(apiUrl("/api/squads")),
    authFetch(apiUrl("/api/matches/me")),
  ]);
  return {
    squads: squadsRes.ok ? await squadsRes.json() : [],
    history: historyRes.ok ? await historyRes.json() : [],
  };
}

function resultFor(match: Match, mySquadId: number): "W" | "D" | "L" {
  const mine = match.homeSquad.id === mySquadId ? match.homeScore : match.awayScore;
  const theirs = match.homeSquad.id === mySquadId ? match.awayScore : match.homeScore;
  return mine > theirs ? "W" : mine < theirs ? "L" : "D";
}

const eventDotColor = (type: MatchEvent["eventType"]) => {
  if (type === "GOAL") return "bg-pulse";
  if (type === "RED_CARD") return "bg-card-red";
  return "bg-chalk-dim";
};

export default function MatchesPage() {
  const { token, ready, authFetch } = useAuth();
  const { result: squadResult } = useMySquad();

  const [lists, setLists] = useState<Lists | null>(null);
  const [opponentId, setOpponentId] = useState("");
  const [match, setMatch] = useState<Match | null>(null);
  const [events, setEvents] = useState<MatchEvent[]>([]);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runs, setRuns] = useState("100");
  const [benchmark, setBenchmark] = useState<BenchmarkResult | null>(null);
  const [benchmarking, setBenchmarking] = useState(false);
  const [benchmarkError, setBenchmarkError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    loadLists(authFetch)
      .then((loaded) => {
        if (!cancelled) setLists(loaded);
      })
      .catch(() => {
        if (!cancelled) setLists({ squads: [], history: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [token, authFetch]);

  const refreshLists = useCallback(async () => {
    try {
      setLists(await loadLists(authFetch));
    } catch {
      // keep the lists we already have
    }
  }, [authFetch]);

  async function showMatch(m: Match) {
    setMatch(m);
    setEvents([]);
    const response = await authFetch(apiUrl(`/api/matches/${m.id}/events`));
    if (response.ok) setEvents(await response.json());
  }

  async function play(path: string, body?: object) {
    setError(null);
    setPlaying(true);
    setMatch(null);
    setEvents([]);
    try {
      const response = await authFetch(apiUrl(path), {
        method: "POST",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (response.status === 401) return;
      if (!response.ok) {
        throw new Error((await response.text()) || "Failed to simulate match");
      }
      await showMatch(await response.json());
      await refreshLists();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setPlaying(false);
    }
  }

  async function runBenchmark() {
    setBenchmarkError(null);
    setBenchmarking(true);
    try {
      const response = await authFetch(apiUrl(`/api/matches/vs-ai/benchmark?runs=${Number(runs) || 100}`));
      if (response.status === 401) return;
      if (!response.ok) throw new Error((await response.text()) || "Benchmark failed");
      setBenchmark(await response.json());
    } catch (err) {
      setBenchmarkError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBenchmarking(false);
    }
  }

  if (ready && !token) return <LoginPrompt title="Matches" action="play matches" />;
  if (!squadResult || !lists) return <LoadingText>Loading matches...</LoadingText>;
  if (squadResult.notFound) return <NoSquadPrompt title="Matches" action="play matches" />;
  if (!squadResult.data) return <LoadingText>{squadResult.error ?? "Loading..."}</LoadingText>;

  const mySquadId = squadResult.data.squad.id;
  const me = lists.squads.find((s) => s.id === mySquadId);
  const aiSquad = lists.squads.find((s) => s.ai);
  const opponents = lists.squads.filter((s) => s.id !== mySquadId && !s.ai);
  const imReady = me?.readyToPlay ?? false;
  const sortedEvents = [...events].sort((a, b) => a.minute - b.minute);

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-12">
      <PageHeader
        title="Matches"
        subtitle="The first match you start each day moves player prices; later matches are just for fun."
      />

      {!imReady && (
        <div className="mt-6">
          <Notice tone="warn">
            Your squad needs a valid starting XI before it can play.{" "}
            <Link href="/squad" className="text-pulse underline">Set your lineup →</Link>
          </Notice>
        </div>
      )}

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <Panel>
          <SectionTitle>Challenge a manager</SectionTitle>
          <p className="mt-1 font-mono text-xs text-chalk-dim">Your squad plays at home.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              play("/api/matches", { opponentSquadId: Number(opponentId) });
            }}
            className="mt-4 flex flex-wrap items-end gap-3"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <FieldLabel htmlFor="opponent">Opponent</FieldLabel>
              <select id="opponent" value={opponentId} onChange={(e) => setOpponentId(e.target.value)} required>
                <option value="">Choose a squad...</option>
                {opponents.map((s) => (
                  <option key={s.id} value={s.id} disabled={!s.readyToPlay}>
                    #{s.id} {s.username}{s.readyToPlay ? "" : " (no valid XI)"}
                  </option>
                ))}
              </select>
            </div>
            <button type="submit" disabled={playing || !imReady || !opponentId}>
              {playing ? "Simulating..." : "Play"}
            </button>
          </form>
          {opponents.length === 0 && (
            <p className="mt-3 font-mono text-xs text-chalk-dim">No other managers yet.</p>
          )}
        </Panel>

        <Panel>
          <SectionTitle>Play the AI manager</SectionTitle>
          <p className="mt-1 font-mono text-xs text-chalk-dim">
            It scouts your weaker side and adapts its tactics.
          </p>
          <div className="mt-4">
            <button onClick={() => play("/api/matches/vs-ai")} disabled={playing || !imReady || !aiSquad?.readyToPlay}>
              {playing ? "Simulating..." : "Play vs AI"}
            </button>
          </div>
          {!aiSquad && <p className="mt-3 font-mono text-xs text-card-red">The AI manager&apos;s squad hasn&apos;t been set up.</p>}
          {aiSquad && !aiSquad.readyToPlay && (
            <p className="mt-3 font-mono text-xs text-card-red">The AI manager has no valid starting XI.</p>
          )}
        </Panel>
      </div>

      {error && <p className="mt-4 font-mono text-sm text-card-red">{error}</p>}

      {match && (
        <div className="mt-10">
          <div className="flex items-center justify-center gap-6 border border-pulse/30 bg-pitch-panel py-8">
            <span className="w-40 text-right font-mono text-sm text-chalk-dim">{match.homeSquad.user.username}</span>
            <span className="font-display text-4xl font-bold text-chalk">
              {match.homeScore} – {match.awayScore}
            </span>
            <span className="w-40 font-mono text-sm text-chalk-dim">{match.awaySquad.user.username}</span>
          </div>
          <p className="mt-2 text-center font-mono text-xs text-chalk-dim">
            {match.pricesUpdated
              ? "This match moved player prices."
              : "No price changes from this match."}
          </p>

          <div className="mt-6">
            <SectionTitle>Match Events</SectionTitle>
          </div>
          {sortedEvents.length === 0 ? (
            <p className="mt-2 font-mono text-sm text-chalk-dim">No events recorded.</p>
          ) : (
            <ul className="mt-4 flex flex-col gap-2">
              {sortedEvents.map((event) => (
                <li key={event.id} className="flex items-center gap-3 font-mono text-sm">
                  <span className="w-10 text-chalk-dim">{event.minute}&apos;</span>
                  <span className={`h-2 w-2 rounded-full ${eventDotColor(event.eventType)}`} />
                  <span className="w-24 text-chalk-dim">{event.eventType.replace("_", " ")}</span>
                  <span className="text-chalk">{event.player.name}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="mt-12">
        <SectionTitle>Recent matches</SectionTitle>
        {lists.history.length === 0 ? (
          <p className="mt-2 font-mono text-sm text-chalk-dim">No matches played yet.</p>
        ) : (
          <table className="mt-4">
            <thead>
              <tr>
                <th>Played</th>
                <th>Home</th>
                <th>Score</th>
                <th>Away</th>
                <th>Result</th>
                <th>Prices</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {lists.history.map((m) => {
                const r = resultFor(m, mySquadId);
                return (
                  <tr key={m.id}>
                    <td className="font-mono text-xs text-chalk-dim">{new Date(m.playedAt).toLocaleString()}</td>
                    <td className="text-chalk">{m.homeSquad.user.username}</td>
                    <td className="font-mono text-chalk">{m.homeScore} – {m.awayScore}</td>
                    <td className="text-chalk">{m.awaySquad.user.username}</td>
                    <td><Tag tone={r === "W" ? "pulse" : r === "L" ? "red" : "dim"}>{r}</Tag></td>
                    <td className="font-mono text-xs text-chalk-dim">{m.pricesUpdated ? "moved" : "—"}</td>
                    <td className="text-right">
                      <button onClick={() => showMatch(m)} className={`${secondaryButton} px-3 py-1 text-xs`}>
                        Events
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {aiSquad?.readyToPlay && imReady && (
        <div className="mt-12">
          <SectionTitle>Scout the AI</SectionTitle>
          <p className="mt-1 font-mono text-xs text-chalk-dim">
            Simulates many matches against the AI without recording them or moving prices.
          </p>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1">
              <FieldLabel htmlFor="runs">Simulations</FieldLabel>
              <input id="runs" type="number" min="1" max="500" value={runs} onChange={(e) => setRuns(e.target.value)} className="w-24" />
            </div>
            <button onClick={runBenchmark} disabled={benchmarking}>
              {benchmarking ? "Running..." : "Run"}
            </button>
          </div>
          {benchmarkError && <p className="mt-3 font-mono text-sm text-card-red">{benchmarkError}</p>}
          {benchmark && (
            <div className="mt-4 grid grid-cols-3 gap-4 font-mono">
              <Panel><div className="text-2xl text-pulse">{benchmark.userWins}</div><div className="text-xs text-chalk-dim">your wins</div></Panel>
              <Panel><div className="text-2xl text-chalk">{benchmark.draws}</div><div className="text-xs text-chalk-dim">draws</div></Panel>
              <Panel>
                <div className="text-2xl text-card-red">{benchmark.aiWins}</div>
                <div className="text-xs text-chalk-dim">AI wins ({Math.round(benchmark.aiWinRate * 100)}%)</div>
              </Panel>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
