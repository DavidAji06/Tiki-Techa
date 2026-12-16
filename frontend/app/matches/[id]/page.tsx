"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import ClubGate from "@/components/ClubGate";
import Crest from "@/components/Crest";
import Icon from "@/components/Icon";
import { Change, EmptyState, Kind, Page, Panel, Skeleton } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { Club } from "@/context/ClubContext";
import { apiUrl, formatPrice } from "@/lib/api";
import { fromMySide, isWatched, markWatched, readBefore, withSides } from "@/lib/match";
import { Match, MatchEvent } from "@/types/match";

export default function MatchPage() {
  const id = Number(useParams<{ id: string }>().id);
  return (
    <ClubGate title="Match">
      {(club) => {
        const match = club.matches.find((m) => m.id === id) ?? club.league?.fixtures.find((f) => f.match?.id === id)?.match;
        if (!match) return <Page><Panel><EmptyState title="Match not found" action={<Link href="/matches" className="btn">See my matches</Link>}>Only your 20 most recent matches can be replayed.</EmptyState></Panel></Page>;
        return <Loader key={id} match={match} club={club} />;
      }}
    </ClubGate>
  );
}

function Loader({ match, club }: { match: Match; club: Club }) {
  const { authFetch } = useAuth();
  const [events, setEvents] = useState<MatchEvent[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    authFetch(apiUrl(`/api/matches/${match.id}/events`))
      .then((res) => { if (!res.ok) throw new Error(); return res.json(); })
      .then((data) => { if (!cancelled) setEvents(data); })
      .catch(() => { if (!cancelled) { setFailed(true); setEvents([]); } });
    return () => { cancelled = true; };
  }, [authFetch, match.id]);
  if (!events) return <Skeleton />;
  return <MatchCentre match={match} club={club} events={events} failed={failed} />;
}

const FULL_TIME = 90;
const REPLAY_SECONDS = 24;

function MatchCentre({ match, club, events, failed }: { match: Match; club: Club; events: MatchEvent[]; failed: boolean }) {
  const me = club.squad.id;
  const view = fromMySide(match, me);
  const sided = useMemo(() => withSides(match, events, me, new Set(club.players.map((p) => p.player.id))), [match, events, me, club.players]);
  const ordered = useMemo(() => sided ?? [...events].sort((a, b) => a.minute - b.minute), [sided, events]);
  // a match is played out the first time it is opened; after that the result shows straight away
  const [minute, setMinute] = useState(() => (failed || isWatched(match.id) ? FULL_TIME : 0));
  const [running, setRunning] = useState(() => !failed && !isWatched(match.id));
  const [speed, setSpeed] = useState(1);
  const clock = useRef(minute);

  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      clock.current = Math.min(FULL_TIME, clock.current + ((now - last) / 1000) * (FULL_TIME / REPLAY_SECONDS) * speed);
      last = now;
      setMinute(clock.current);
      if (clock.current >= FULL_TIME) { setRunning(false); markWatched(match.id); }
      else frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [running, speed, match.id]);

  const over = minute >= FULL_TIME;
  const shown = ordered.filter((e) => e.minute <= minute);
  const count = (home: boolean) => sided?.filter((e) => e.eventType === "GOAL" && e.homeSide === home && e.minute <= minute).length ?? 0;
  const known = over || sided !== null;
  const score: [number | string, number | string] = over ? [match.homeScore, match.awayScore] : known ? [count(true), count(false)] : ["?", "?"];

  const skip = () => { clock.current = FULL_TIME; setMinute(FULL_TIME); setRunning(false); markWatched(match.id); };
  const replay = () => { clock.current = 0; setMinute(0); setRunning(true); };

  const team = (side: "home" | "away") => {
    const squad = side === "home" ? match.homeSquad : match.awaySquad;
    return (
      <div className={`flex min-w-0 flex-col items-center gap-3 text-center ${side === "home" ? "sm:flex-row-reverse sm:text-right" : "sm:flex-row sm:text-left"}`}>
        <Crest name={squad.user.username} size={72} />
        <div className="min-w-0 max-w-full"><Link href={`/managers/${squad.id}`} className="block truncate font-display text-2xl font-bold hover:text-turf sm:text-4xl">{squad.user.username}</Link>{squad.id === me && <div className="text-dim">You</div>}</div>
      </div>
    );
  };

  return (
    <Page>
      <div className="mb-4 flex items-center justify-between gap-4"><Link href="/matches" className="link">All matches</Link><Kind league={match.league} /></div>
      <section className="panel overflow-hidden">
        <h1 className="sr-only">{match.homeSquad.user.username} against {match.awaySquad.user.username}</h1>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-4 pb-6 pt-8 sm:gap-8 sm:px-8">
          {team("home")}
          <div className="text-center">
            <div className="flex items-center justify-center gap-3 font-display text-[clamp(4rem,12vw,9rem)] font-extrabold leading-[0.8]">
              <span key={`h${score[0]}`} className="goal-in">{score[0]}</span><span className="text-[0.5em] text-dim">&ndash;</span><span key={`a${score[1]}`} className="goal-in">{score[1]}</span>
            </div>
            <div className="mt-5 font-display text-2xl font-bold text-turf">{over ? "Full time" : `${Math.floor(minute)}'`}</div>
          </div>
          {team("away")}
        </div>

        <div className="px-5 pb-6 sm:px-8">
          <div className="relative h-20" aria-hidden="true">
            <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-raised"><div className="h-full origin-left bg-turf" style={{ transform: `scaleX(${minute / FULL_TIME})` }} /></div>
            <div className="absolute left-1/2 top-1/2 h-4 w-px -translate-y-1/2 bg-chalk" />
            {shown.map((e) => {
              const above = e.homeSide ?? true;
              return <span key={e.id} className={`absolute -translate-x-1/2 ${above ? "top-0.5" : "bottom-0.5"}`} style={{ left: `${(e.minute / FULL_TIME) * 100}%` }}><EventMark type={e.eventType} /></span>;
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {over ? <button className="btn btn-quiet btn-small" onClick={replay}>Watch replay</button> : (
              <>
                <button className="btn btn-quiet btn-small" onClick={() => setRunning((r) => !r)}>{running ? "Pause" : "Resume"}</button>
                <button className="btn btn-quiet btn-small" aria-pressed={speed === 3} onClick={() => setSpeed((s) => (s === 1 ? 3 : 1))}>{speed === 1 ? "Speed up" : "Normal speed"}</button>
                <button className="btn btn-quiet btn-small" onClick={skip}>Skip to full time</button>
              </>
            )}
          </div>
        </div>
      </section>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Match events">
          {failed && <p className="text-down">The events couldn&apos;t be loaded. Refresh the page to try again.</p>}
          {!failed && !shown.length && <p className="text-dim">{over ? "No goals and no cards." : "Nothing yet."}</p>}
          <ol aria-live={running ? "polite" : "off"}>
            {[...shown].reverse().map((e) => (
              <li key={e.id} className="feed-in flex items-center gap-4 border-t border-line py-2.5 first:border-t-0">
                <span className="w-9 text-right font-display text-xl font-bold text-dim">{e.minute}&apos;</span>
                <EventMark type={e.eventType} />
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{e.player.name}</span>
                  <span className="block text-sm text-dim">{{ GOAL: "Goal", YELLOW_CARD: "Yellow card", RED_CARD: "Red card" }[e.eventType]}{e.homeSide !== null && ` for ${(e.homeSide ? match.homeSquad : match.awaySquad).user.username}`}</span></span>
              </li>
            ))}
          </ol>
          {!sided && !failed && events.length > 0 && <p className="mt-3 text-sm text-dim">This match is too old to show which side each player was on.</p>}
        </Panel>
        {over && <Aftermath match={match} club={club} outcome={view.outcome} />}
      </div>
    </Page>
  );
}

function EventMark({ type }: { type: MatchEvent["eventType"] }) {
  if (type === "GOAL") return <span className="grid size-6 place-items-center rounded-full bg-turf text-on-turf"><Icon name="ball" size={18} /></span>;
  return <span className="grid size-6 place-items-center"><span className={`h-5 w-3.5 rounded-sm ${type === "RED_CARD" ? "bg-down" : "bg-level"}`} /></span>;
}

function Aftermath({ match, club, outcome }: { match: Match; club: Club; outcome: "W" | "D" | "L" }) {
  const [before] = useState(() => readBefore(match.id));
  const opponent = fromMySide(match, club.squad.id).opponent.id;
  const vsAi = club.squads.some((s) => s.ai && s.id === opponent);
  const points = { W: 3, D: 1, L: 0 }[outcome];
  const changes = before ? club.players.filter((p) => p.player.id in before.prices).map((p) => ({ player: p.player, change: Number(p.player.nowCost) - before.prices[p.player.id] })).filter((c) => Math.abs(c.change) > 0.01).sort((a, b) => b.change - a.change) : [];
  return (
    <div className="grid gap-4">
      <Panel title={{ W: "You won", D: "You drew", L: "You lost" }[outcome]} action={match.league && <span className="font-display text-2xl font-bold text-turf">{points ? `+${points} ${points === 1 ? "point" : "points"}` : "No points"}</span>}>
        {match.league && before?.table && club.league ? <TableMove before={before.table} club={club} /> : <p className="text-dim">{match.league ? "This result counts in the league table." : "Friendlies don't affect the league table."}</p>}
      </Panel>
      <Panel title="Player prices">
        {changes.length ? (
          <ul>{changes.map((c) => <li key={c.player.id} className="flex items-center justify-between gap-4 border-t border-line py-2.5 first:border-t-0"><span className="min-w-0 truncate font-semibold">{c.player.name}</span><span className="flex shrink-0 gap-4"><span className="text-dim">{formatPrice(c.player.nowCost)}</span><Change value={c.change} /></span></li>)}</ul>
        ) : <p className="text-dim">{match.pricesUpdated ? before ? "None of your starters' prices changed." : "This match moved player prices." : vsAi ? "Matches against the AI don't move prices." : "This match didn't move any prices."}</p>}
      </Panel>
    </div>
  );
}

const ROW = 44;
/** The table as it was before the match, which then slides into its new order. */
function TableMove({ before, club }: { before: number[]; club: Club }) {
  const [moved, setMoved] = useState(false);
  useEffect(() => { const t = setTimeout(() => setMoved(true), 700); return () => clearTimeout(t); }, []);
  const rows = club.league!.table;
  return (
    <ol className="relative" style={{ height: rows.length * ROW }}>
      {rows.map((r, i) => {
        const was = before.indexOf(r.squadId);
        const mine = r.squadId === club.squad.id;
        return (
          <li key={r.squadId} className={`absolute inset-x-0 flex items-center gap-3 rounded-md px-3 ${mine ? "z-10 bg-raised font-bold" : ""}`}
            style={{ height: ROW, transform: `translateY(${(moved || was < 0 ? i : was) * ROW}px)`, transition: "transform 900ms cubic-bezier(0.6, 0, 0.1, 1)" }}>
            <span className={`w-6 text-right font-display text-xl font-bold ${mine ? "text-turf" : "text-dim"}`}>{(moved || was < 0 ? i : was) + 1}</span>
            <Crest name={r.username} size={28} /><span className="min-w-0 flex-1 truncate">{r.username}</span><span className="font-display text-xl font-bold">{r.points}</span>
          </li>
        );
      })}
    </ol>
  );
}
