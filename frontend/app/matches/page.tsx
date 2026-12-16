"use client";

import Link from "next/link";
import ClubGate from "@/components/ClubGate";
import AiPicker, { useChosenAi } from "@/components/AiPicker";
import Crest from "@/components/Crest";
import Results from "@/components/Results";
import { EmptyState, Page, PageHeader, Panel } from "@/components/ui";
import { usePlay } from "@/components/usePlay";
import { Club } from "@/context/ClubContext";
import { AI_LEVELS } from "@/lib/ai";
import { dailyMarketAvailable } from "@/lib/match";
import { startingXIProblem } from "@/lib/positions";

export default function PlayPage() {
  return <ClubGate title="Play">{(club) => <Play club={club} />}</ClubGate>;
}

function Play({ club }: { club: Club }) {
  const { play, playing, error } = usePlay(club);
  const me = club.squad.id;
  const problem = startingXIProblem(club.players.filter((p) => p.starting).map((p) => p.player.positionId));
  const ai = useChosenAi(club.squads);
  const managers = club.squads.filter((s) => s.id !== me && !s.ai);
  const left = club.league?.fixtures.filter((f) => !f.match).length ?? 0;
  const marketOpen = dailyMarketAvailable(club.matches, me, club.squads);

  return (
    <Page>
      <PageHeader title="Play" aside={left > 0 && <Link href="/fixtures" className="btn">{left} league {left === 1 ? "match" : "matches"} to play</Link>}>
        Only matches against other managers count. League matches earn points, and {marketOpen ? "your first match today against a manager moves your starters' prices." : "today's price change is done, so prices won't move again until tomorrow."}
      </PageHeader>
      {problem && <p className="mb-4 text-level">You need a full starting XI before you can play. <Link href="/squad" className="link">Pick your XI</Link></p>}
      {error && <p role="alert" className="mb-4 text-down">{error}</p>}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="grid gap-4">
          <section className="panel p-5 sm:p-7">
            <h2 className="!text-4xl">Play the AI</h2>
            <p className="mb-5 mt-2 text-dim">Pick how hard you want it. These matches are practice: no points, and no price changes.</p>
            <AiPicker squads={club.squads} />
            {ai ? (
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-4">
                <div className="min-w-0 flex-1 basis-64">
                  <h3 className="text-2xl">{ai.username}</h3>
                  <p className="mt-1 max-w-[48ch] text-dim">{AI_LEVELS[ai.difficulty!].blurb}</p>
                </div>
                <div className="flex gap-2">
                  <Link href={`/managers/${ai.id}`} className="btn btn-quiet">View squad</Link>
                  <button className="btn" disabled={playing || problem !== null} onClick={(e) => play(e, { squadId: ai.id, username: ai.username, ai: true })}>Play {AI_LEVELS[ai.difficulty!].label}</button>
                </div>
              </div>
            ) : <p className="mt-4 text-level">The AI managers haven&apos;t got squads yet. They pick them once the player list has been loaded.</p>}
          </section>
          <Panel title="Managers" flush>
            {managers.length ? (
              <ul>
                {managers.map((s) => (
                  <li key={s.id} className="flex min-h-16 items-center gap-4 border-t border-line px-5 py-2">
                    <Crest name={s.username} size={36} />
                    <span className="min-w-0 flex-1"><Link href={`/managers/${s.id}`} className="block truncate font-semibold hover:text-turf hover:underline">{s.username}</Link><span className="block text-sm text-dim">{s.readyToPlay ? `Attack ${s.attackRating.toFixed(1)}, defence ${s.defenseRating.toFixed(1)}` : `Still building, ${s.playerCount} of 15 signed`}</span></span>
                    <button className="btn btn-quiet btn-small" disabled={playing || !s.readyToPlay || problem !== null} aria-label={`Play a friendly against ${s.username}`} onClick={(e) => play(e, { squadId: s.id, username: s.username })}>Play friendly</button>
                  </li>
                ))}
              </ul>
            ) : <div className="px-5 pb-3"><EmptyState title="You're the first one here">Other managers show up as soon as they create a squad.</EmptyState></div>}
          </Panel>
        </div>
        <Panel title="Your last 20 matches" flush>
          {club.matches.length ? <Results matches={club.matches} mySquadId={me} /> : <p className="px-5 pb-5 text-dim">No matches yet. Play one and it will be saved here to replay.</p>}
        </Panel>
      </div>
    </Page>
  );
}
