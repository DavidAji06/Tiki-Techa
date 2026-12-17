"use client";

import Link from "next/link";
import { useState } from "react";
import AiPicker, { useChosenAi } from "@/components/AiPicker";
import ClubGate from "@/components/ClubGate";
import { EmptyState, Page, PageHeader, Panel } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { Club } from "@/context/ClubContext";
import { AI_LEVELS } from "@/lib/ai";
import { apiUrl, errorText } from "@/lib/api";
import { startingXIProblem } from "@/lib/positions";
import { BenchmarkResult } from "@/types/match";
import { AiLevel } from "@/types/squad";

export default function ScoutPage() {
  return <ClubGate title="AI scout">{(club) => <Scout club={club} />}</ClubGate>;
}

function Scout({ club }: { club: Club }) {
  const { authFetch } = useAuth();
  const [runs, setRuns] = useState(100);
  const [result, setResult] = useState<(BenchmarkResult & { level: AiLevel }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const starters = club.players.filter((p) => p.starting);
  const problem = startingXIProblem(starters.map((p) => p.player.positionId));
  const ai = useChosenAi(club.squads);
  const mine = club.squads.find((s) => s.id === club.squad.id);

  if (problem || !ai || !mine) return (
    <Page><h1 className="mb-6">AI scout</h1><Panel>
      {problem ? <EmptyState title="Pick your XI first" action={<Link href="/squad" className="btn">Pick my XI</Link>}>The AI can only scout a full starting lineup.</EmptyState>
        : <EmptyState title="The AI managers aren't ready">They pick their squads once the player list has been loaded.</EmptyState>}
    </Panel></Page>
  );
  // mirrors scoutOpponent in MatchService; the easy level has no tactics to apply
  const target = mine.defenseRating < mine.attackRating ? "defence" : "attack";
  const adapts = ai.difficulty !== "EASY";

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const res = await authFetch(apiUrl(`/api/matches/vs-ai/benchmark?aiSquadId=${ai!.id}&runs=${runs}`));
      if (!res.ok) throw new Error(await errorText(res, "The test matches couldn't be played."));
      setResult({ ...(await res.json()), level: ai!.difficulty! });
    } catch (err) {
      setError(err instanceof TypeError ? "The game server isn't answering. Try again in a moment." : (err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const bars = result && [["You win", result.userWins, "bg-up"], ["Draw", result.draws, "bg-level"], ["AI wins", result.aiWins, "bg-down"]] as const;

  return (
    <Page>
      <PageHeader title="AI scout">See your team the way an AI manager does, then test your XI against any level. Nothing here is recorded or moves prices.</PageHeader>
      <section className="panel p-5 sm:p-8">
        <h2 className="max-w-[18ch] !text-[clamp(2.75rem,6vw,5rem)] !font-extrabold !leading-[0.9]">{adapts ? `It will go after your ${target}` : `Your weaker side is your ${target}`}</h2>
        <p className="mt-4 max-w-[58ch] text-lg text-dim">
          {!adapts ? "The easy manager won't notice, but the others will." : target === "defence" ? "Your back line rates below your attack, so expect the AI to press forward." : "Your attack doesn't rate above your defence, so expect the AI to sit back and control the game."}
        </p>
        <dl className="mt-6 grid max-w-2xl gap-4 sm:grid-cols-2">
          <div><dt className="text-dim">Attack rating</dt><dd className="font-display text-4xl font-bold">{mine.attackRating.toFixed(1)}</dd><dd className="text-sm text-dim">Goals and assists per midfielder and forward</dd></div>
          <div><dt className="text-dim">Defence rating</dt><dd className="font-display text-4xl font-bold">{mine.defenseRating.toFixed(1)}</dd><dd className="text-sm text-dim">Clean sheets, less a tenth of goals conceded, per defender and keeper</dd></div>
        </dl>
      </section>
      <Panel title="Test your XI" className="mt-4">
        <AiPicker squads={club.squads} />
        <p className="mb-5 mt-3 text-dim">{AI_LEVELS[ai.difficulty!].blurb} <Link href={`/managers/${ai.id}`} className="link">View its squad</Link></p>
        <div className="flex flex-wrap items-end gap-6">
          <label className="flex-1 basis-64 text-dim">{runs} test {runs === 1 ? "match" : "matches"}<input type="range" min={50} max={500} step={50} value={runs} onChange={(e) => setRuns(Number(e.target.value))} className="mt-2 block w-full accent-turf" /></label>
          <button className="btn" disabled={busy} onClick={run}>{busy ? "Playing test matches" : "Run test matches"}</button>
        </div>
        {error && <p role="alert" className="mt-4 text-down">{error}</p>}
        {bars && result && (
          <div className="mt-6" aria-live="polite">
            <p className="mb-3 font-semibold">Against {AI_LEVELS[result.level].label}</p>
            <div className="flex h-14 gap-1 overflow-hidden rounded-md" aria-hidden="true">{bars.map(([label, n, colour]) => n > 0 && <div key={label} className={colour} style={{ width: `${(n / result.runs) * 100}%` }} />)}</div>
            <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
              {bars.map(([label, n, colour]) => <div key={label}><dt className="flex items-center gap-2 text-dim"><span className={`size-3 rounded-sm ${colour}`} />{label}</dt><dd className="font-display text-4xl font-bold">{Math.round((n / result.runs) * 100)}%</dd><dd className="text-sm text-dim">{n} of {result.runs}</dd></div>)}
            </dl>
          </div>
        )}
      </Panel>
    </Page>
  );
}
