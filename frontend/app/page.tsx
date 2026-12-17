"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useChosenAi } from "@/components/AiPicker";
import ClubGate, { CreateSquad } from "@/components/ClubGate";
import Crest from "@/components/Crest";
import Icon from "@/components/Icon";
import LeagueTable, { signed } from "@/components/LeagueTable";
import ColoursBadge from "@/components/ColoursBadge";
import NextGameweek from "@/components/NextGameweek";
import { Pitch, PlayerToken } from "@/components/Pitch";
import Results from "@/components/Results";
import { useMomentum } from "@/components/fx/useMomentum";
import { Change, EmptyState, Figures, Form, LeagueMissing, Page, Panel } from "@/components/ui";
import { usePlay } from "@/components/usePlay";
import { useAuth } from "@/context/AuthContext";
import { Club, useClub } from "@/context/ClubContext";
import { AI_LEVELS } from "@/lib/ai";
import { formatPrice } from "@/lib/api";
import { COLOURS, COLOUR_KEYS } from "@/lib/colours";
import { DEMO_TOKEN } from "@/lib/demoToken";
import { dailyMarketAvailable, fromMySide, startedByMe, streak } from "@/lib/match";
import { milestones } from "@/lib/milestones";
import { useSeen } from "@/lib/seen";
import { SQUAD_SIZE, formation, ordinal, startingXIProblem } from "@/lib/positions";
import { Player } from "@/types/player";

export default function Home() {
  const { token, ready } = useAuth();
  const { state } = useClub();
  if (ready && !token) return <Landing />;
  if (state.status === "noSquad") return <Setup club={null} />;
  return (
    <ClubGate title="Your club">
      {(club) => {
        const xiReady = startingXIProblem(club.players.filter((p) => p.starting).map((p) => p.player.positionId)) === null;
        return xiReady ? <Hub club={club} /> : <Setup club={club} />;
      }}
    </ClubGate>
  );
}

// An example XI for the front page. Positions and club colours only: no real players are implied.
const EXAMPLE: Player[] = ([[4, "ARS", "Striker"], [4, "NEW", "Striker"], [3, "LIV", "Winger"], [3, "CHE", "Playmaker"], [3, "WOL", "Anchor"], [3, "MCI", "Winger"],
  [2, "TOT", "Fullback"], [2, "AVL", "Stopper"], [2, "BHA", "Sweeper"], [2, "MUN", "Fullback"], [1, "FUL", "Keeper"]] as const).map(([positionId, shortName, name], i) => ({
  id: i + 1, name, positionId, team: { id: i, name: shortName, shortName }, totalPoints: 0, nowCost: 0, selectedByPercent: 0, minutes: 0, goalsScored: 0, assists: 0, cleanSheets: 0, goalsConceded: 0,
}));

function Landing() {
  const { login } = useAuth();
  const router = useRouter();
  const momentum = useMomentum<number>();
  return (
    <div className="mx-auto grid max-w-[84rem] items-center gap-10 px-4 pb-16 pt-6 sm:px-8 lg:min-h-[calc(100dvh-5rem)] lg:grid-cols-[1fr_1.05fr]">
      <div>
        <h1 className="!text-[clamp(3.5rem,8.5vw,7.5rem)] !font-extrabold !leading-[0.86]">Fantasy football you actually play</h1>
        <p className="mt-6 max-w-[46ch] text-lg text-dim">
          Spend £100m on real Premier League players. Pick your XI, play every other manager home and away, and trade as prices move.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/register" className="btn">Start a club</Link>
          <button className="btn btn-quiet" onClick={() => { login(DEMO_TOKEN); router.push("/"); }}>Try the demo club</button>
        </div>
        <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-3">
          {COLOUR_KEYS.map((c) => <li key={c} data-colours={c} className="flex items-center gap-2 font-display text-2xl font-bold text-turf"><ColoursBadge colours={c} size={34} />{COLOURS[c].name}</li>)}
        </ul>
        <p className="mt-2 text-sm text-dim">Pick your colours when you join.</p>
      </div>
      <div>
        <Pitch players={EXAMPLE} className="h-[34rem]" token={(p) => <PlayerToken player={p} momentum={momentum} size={54} />} />
        <p className="mt-3 text-sm text-dim">Go on, knock them about.</p>
      </div>
    </div>
  );
}

function Setup({ club }: { club: Club | null }) {
  const count = club?.players.length ?? 0;
  const step = !club ? 0 : count < SQUAD_SIZE ? 1 : 2;
  const steps = [
    { title: "Create your squad", body: "You start with £100m.", action: <CreateSquad /> },
    { title: "Sign 15 players", body: `Two keepers, five defenders, five midfielders and three forwards, with no more than three from one club.${club ? ` You have ${count}.` : ""}`, action: <Link href="/players" className="btn">Open the market</Link> },
    { title: "Pick your starting XI", body: "One keeper, three to five defenders, two to five midfielders and one to three forwards.", action: <Link href="/squad" className="btn">Pick my XI</Link> },
    { title: "Play your first match", body: "Matches against other managers earn league points, and the first one each day moves your starters' prices.", action: null },
  ];
  return (
    <Page>
      <h1 className="mb-8">{count ? "Finish building your club" : "Build your club"}</h1>
      <ol className="panel max-w-3xl">
        {steps.map((s, i) => (
          <li key={s.title} aria-current={i === step ? "step" : undefined} className={`flex gap-5 p-5 ${i ? "border-t border-line" : ""} ${i > step ? "text-dim" : ""}`}>
            <span className={`grid size-10 shrink-0 place-items-center rounded-full font-display text-2xl font-bold ${i < step ? "bg-up text-ground" : i === step ? "bg-turf text-on-turf" : "bg-raised"}`}>
              {i < step ? <Icon name="check" size={16} /> : i + 1}
            </span>
            <div>
              <h2>{s.title}</h2>
              <p className="mt-1 max-w-[54ch] text-dim">{s.body}</p>
              {i === step && <div className="mt-4">{s.action}</div>}
            </div>
          </li>
        ))}
      </ol>
    </Page>
  );
}

/** Newest match id this manager has been told about. On a first visit, anything over a day old counts as seen. */
function lastSeen(key: string, club: Club) {
  const old = club.matches.filter((m) => Date.now() - new Date(m.playedAt).getTime() > 24 * 3600e3).map((m) => m.id);
  try { return Number(localStorage.getItem(key) ?? Math.max(0, ...old)); } catch { return Infinity; }
}

function Hub({ club }: { club: Club }) {
  const { username } = useAuth();
  const { play, playing, error } = usePlay(club);
  const momentum = useMomentum<number>();
  const seenKey = `seen-match-${username}`;
  const [seen, setSeen] = useState(() => lastSeen(seenKey, club));

  const me = club.squad.id;
  const starters = club.players.filter((p) => p.starting).map((p) => p.player);
  const results = club.matches.map((m) => fromMySide(m, me));
  const run = streak(results.map((r) => r.outcome));
  const row = club.league?.table.find((r) => r.squadId === me);
  const position = club.league ? club.league.table.findIndex((r) => r.squadId === me) + 1 : 0;
  const next = club.league?.fixtures.find((f) => !f.match && f.opponentReady);
  const ai = useChosenAi(club.squads);
  const opponent = next ? { squadId: next.opponentSquadId, username: next.opponentUsername } : ai ? { squadId: ai.id, username: ai.username, ai: true } : null;
  const theirRow = club.league?.table.findIndex((r) => r.squadId === opponent?.squadId) ?? -1;
  const marketOpen = dailyMarketAvailable(club.matches, me, club.squads);
  const away = club.matches.filter((m) => m.id > seen && !startedByMe(m, me, club.squads));
  const value = club.players.reduce((n, p) => n + Number(p.player.nowCost), 0);
  const weekly = club.movements && club.players.reduce((n, p) => n + (club.movements!.get(p.player.id) ?? 0), 0);
  const movers = [...club.players].map((p) => ({ ...p, change: club.movements ? club.movements.get(p.player.id) ?? 0 : Number(p.player.nowCost) - Number(p.purchasePrice) }))
    .filter((p) => p.change).sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 5);
  const goals = milestones(club);
  const newest = Math.max(0, ...club.matches.map((m) => m.id));
  const { before: lastResult } = useSeen("result", newest);
  const added = lastResult === null ? 0 : club.matches.filter((m) => m.id > lastResult).length;

  function dismiss() {
    try { localStorage.setItem(seenKey, String(newest)); } catch { /* shows again next time */ }
    setSeen(newest);
  }

  return (
    <Page>
      {away.length > 0 && (
        <section className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[10px] bg-raised px-5 py-4" aria-label="While you were away">
          <p className="min-w-0 flex-1 basis-72">
            <strong className="block font-display text-2xl leading-tight">
              {(() => { const r = fromMySide(away[0], me); return `${r.opponent.user.username} played you while you were away. You ${{ W: "won", D: "drew", L: "lost" }[r.outcome]} ${r.mine}–${r.theirs}.`; })()}
            </strong>
            {away.length > 1 && <span className="text-dim">{away.length - 1} more {away.length === 2 ? "result" : "results"} below.</span>}
          </p>
          <Link href={`/matches/${away[0].id}`} onClick={dismiss} className="btn btn-small">Watch replay</Link>
          <button onClick={dismiss} className="btn btn-quiet btn-small">Dismiss</button>
        </section>
      )}

      {club.nextGameweek && <div className="panel mb-4 px-5 py-3 sm:px-7"><NextGameweek next={club.nextGameweek} /></div>}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <section className="panel grid min-w-0 overflow-hidden md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="flex min-w-0 flex-col p-5 sm:p-7">
            {opponent ? (
              <>
                <p className="font-semibold text-dim">{next ? `Next league match, ${next.home ? "at home" : "away"}` : club.league ? "All league matches played" : "Ready for a friendly"}</p>
                <div className="mt-5 grid gap-5">
                  <Crest name={opponent.username} size={104} />
                  <div className="min-w-0">
                    <h1 className={`break-words !font-extrabold !leading-[0.95] ${opponent.username.length > 12 ? "!text-[clamp(2.25rem,3.4vw,3rem)]" : "!text-[clamp(3rem,4.6vw,4.25rem)]"}`}>{opponent.username}</h1>
                    <p className="mt-2 text-dim">
                      {theirRow >= 0 && position ? `They're ${ordinal(theirRow + 1)}, you're ${ordinal(position)}` : ai?.difficulty ? `${AI_LEVELS[ai.difficulty].label} AI manager` : "Manager"}
                    </p>
                    <Link href={`/managers/${opponent.squadId}`} className="link mt-2 inline-block">View their squad</Link>
                  </div>
                </div>
                <div className="mt-auto pt-8">
                  <button className="btn w-full !min-h-14 text-lg" disabled={playing} onClick={(e) => play(e, opponent, next ? { league: true, home: next.home } : {})}>
                    <Icon name="play" size={16} />{next ? "Play league match" : "Play friendly"}
                  </button>
                  <p className="mt-3 text-sm text-dim">{!next ? "Matches against the AI don't earn points or move prices." : marketOpen ? "This is your first match today, so it also moves your starters' prices." : "Three points for a win. Today's price change is done, so prices won't move."}</p>
                  {error && <p role="alert" className="mt-3 text-down">{error}</p>}
                </div>
              </>
            ) : (
              <EmptyState title="Nobody to play yet" action={<Link className="btn" href="/matches">See managers</Link>}>No other manager has a full starting XI.</EmptyState>
            )}
          </div>
          <div className="min-w-0 border-line max-md:border-t md:border-l">
            <Pitch players={starters} className="h-[27rem] !rounded-none" token={(p) => <PlayerToken player={p} momentum={momentum} size={42} />} />
            <div className="flex items-center justify-between gap-4 px-5 py-3"><span className="font-semibold">Your XI, {formation(starters.map((p) => p.positionId))}</span><Link href="/squad" className="link">Change lineup</Link></div>
          </div>
        </section>

        <Panel title="League" flush className="xl:row-span-2" action={club.league && <Link href="/league" className="link">Full table</Link>}>
          {club.league ? (
            <>
              <LeagueTable rows={club.league.table} mySquadId={me} />
              <div className="border-t border-line p-5">
                <p className="mb-2 text-sm text-dim">{club.league.fixtures.filter((f) => f.match).length} of {club.league.fixtures.length} matches played</p>
                <div className="flex gap-1" aria-hidden="true">{club.league.fixtures.map((f, i, all) => <span key={i} className={`h-2 flex-1 rounded-sm ${i < all.filter((x) => x.match).length ? "bg-turf" : "bg-raised"}`} />)}</div>
              </div>
            </>
          ) : <div className="px-5 pb-5"><LeagueMissing /></div>}
        </Panel>

        <div className="panel flex flex-wrap items-center justify-between gap-x-10 gap-y-4 px-5 py-4 sm:px-7">
          <Figures items={[
            ...(row ? [{ label: "Position", value: ordinal(position) }, { label: "Points", value: row.points }, { label: "Goal difference", value: signed(row.goalsFor - row.goalsAgainst) }] : []),
            ...(run > 1 ? [{ label: "Wins in a row", value: run }] : []),
            { label: "Squad value", value: formatPrice(value) },
            { label: "To spend", value: formatPrice(club.squad.budgetRemaining) },
          ]} />
          <div><p className="mb-1 text-sm text-dim">Last five</p><Form form={results.slice(0, 5).map((r) => r.outcome).reverse().join("")} added={added} key={newest} /></div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-[1.2fr_1fr_1fr]">
        <Panel title="Results" flush action={<Link href="/matches" className="link">All matches</Link>}>
          {club.matches.length ? <Results matches={club.matches.slice(0, 5)} mySquadId={me} /> : <p className="px-5 pb-5 text-dim">No matches yet. Your results will appear here.</p>}
        </Panel>
        <Panel title="Your movers" action={weekly !== null && <Change value={weekly} />}>
          <p className="mb-2 text-sm text-dim">{club.movements ? "Price changes over seven days" : "Price change since you signed them"}</p>
          {movers.length ? (
            <ul>{movers.map((p) => <li key={p.id} className="flex items-center justify-between gap-3 border-t border-line py-2.5"><span className="min-w-0 truncate font-semibold">{p.player.name}</span><span className="flex shrink-0 items-center gap-4"><span className="text-dim">{formatPrice(p.player.nowCost)}</span><Change value={p.change} /></span></li>)}</ul>
          ) : <p className="text-dim">None of your players&apos; prices have moved yet.</p>}
        </Panel>
        <Panel title="Milestones" action={<span className="text-dim">{goals.filter((g) => g.done).length} of {goals.length}</span>} className="lg:max-xl:col-span-2">
          <ul className="grid gap-x-6 sm:max-xl:grid-cols-2">
            {goals.map((g) => <li key={g.label} className={`flex items-center gap-3 py-1.5 ${g.done ? "" : "text-dim"}`}><span className={`grid size-5 shrink-0 place-items-center rounded-full ${g.done ? "bg-turf text-on-turf" : "border border-chalk"}`}>{g.done && <Icon name="check" size={10} />}</span>{g.label}<span className="sr-only">{g.done ? "(done)" : "(not yet)"}</span></li>)}
          </ul>
        </Panel>
      </div>
    </Page>
  );
}
