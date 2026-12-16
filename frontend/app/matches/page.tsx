"use client";

import Link from "next/link";
import ClubGate from "@/components/ClubGate";
import Crest from "@/components/Crest";
import Results from "@/components/Results";
import { EmptyState, Page, PageHeader, Panel } from "@/components/ui";
import { usePlay } from "@/components/usePlay";
import { Club } from "@/context/ClubContext";
import { dailyMarketAvailable } from "@/lib/match";
import { startingXIProblem } from "@/lib/positions";

export default function PlayPage() {
  return <ClubGate title="Play">{(club) => <Play club={club} />}</ClubGate>;
}

function Play({ club }: { club: Club }) {
  const { play, playing, error } = usePlay(club);
  const me = club.squad.id;
  const problem = startingXIProblem(club.players.filter((p) => p.starting).map((p) => p.player.positionId));
  const ai = club.squads.find((s) => s.ai);
  const managers = club.squads.filter((s) => s.id !== me && !s.ai);
  const left = club.league?.fixtures.filter((f) => !f.match).length ?? 0;
  const marketOpen = dailyMarketAvailable(club.matches, me, club.squads);

  return (
    <Page>
      <PageHeader title="Play" aside={left > 0 && <Link href="/fixtures" className="btn">{left} league {left === 1 ? "match" : "matches"} to play</Link>}>
        Friendlies are for fun: play anyone, as often as you like. {marketOpen ? "Your first match today moves your starters' prices." : "Today's price change is done, so these won't move prices."}
      </PageHeader>
      {problem && <p className="mb-4 text-level">You need a full starting XI before you can play. <Link href="/squad" className="link">Pick your XI</Link></p>}
      {error && <p role="alert" className="mb-4 text-down">{error}</p>}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="grid gap-4">
          <section className="panel flex flex-wrap items-center gap-5 p-5 sm:p-7">
            <Crest name={ai?.username ?? "ai_manager"} size={88} />
            <div className="min-w-0 flex-1 basis-64">
              <h2 className="!text-4xl">The AI manager</h2>
              <p className="mt-2 max-w-[46ch] text-dim">It finds the weaker half of your team before kick-off and sets up to exploit it. <Link href="/scout" className="link">See what it sees</Link></p>
              {!ai?.readyToPlay && <p className="mt-2 text-level">The AI&apos;s squad hasn&apos;t been set up on this server.</p>}
            </div>
            <button className="btn" disabled={playing || !ai?.readyToPlay || problem !== null} onClick={(e) => play(e, { squadId: ai!.id, username: ai!.username, ai: true })}>Play the AI</button>
          </section>
          <Panel title="Managers" flush>
            {managers.length ? (
              <ul>
                {managers.map((s) => (
                  <li key={s.id} className="flex min-h-16 items-center gap-4 border-t border-line px-5 py-2">
                    <Crest name={s.username} size={36} />
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{s.username}</span><span className="block text-sm text-dim">{s.readyToPlay ? "Ready to play" : `Still building, ${s.playerCount} of 15 signed`}</span></span>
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
