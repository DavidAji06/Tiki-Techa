"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import ClubGate from "@/components/ClubGate";
import Crest, { crestColours } from "@/components/Crest";
import Icon from "@/components/Icon";
import Shirt from "@/components/Shirt";
import { Kind } from "@/components/MatchType";
import { Change, EmptyState, Page, Panel, Skeleton } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { Club } from "@/context/ClubContext";
import { apiUrl } from "@/lib/api";
import { fromMySide, isWatched, markWatched, withSides } from "@/lib/match";
import { MATCH_TYPES, PLANS, worth } from "@/lib/matchTypes";
import { getPositionLabel, ordinal } from "@/lib/positions";
import { findFixture, roundName } from "@/lib/privateLeagues";
import { Match, MatchEvent, Performance } from "@/types/match";

export default function MatchPage() {
  const id = Number(useParams<{ id: string }>().id);
  return (
    <ClubGate title="Match">
      {(club) => {
        // anyone can watch the play-off
        const match = club.matches.find((m) => m.id === id) ?? findFixture(club, (f) => f.match?.id === id)?.fixture.match
          ?? club.seasons?.seasons.flatMap((s) => s.playOff?.fixtures ?? []).find((f) => f.match?.id === id)?.match;
        if (!match) return <Page><Panel><EmptyState title="Match not found" action={<Link href="/matches" className="btn">See my matches</Link>}>Only your 20 most recent matches can be replayed.</EmptyState></Panel></Page>;
        return <Loader key={id} match={match} club={club} />;
      }}
    </ClubGate>
  );
}

function Loader({ match, club }: { match: Match; club: Club }) {
  const { authFetch } = useAuth();
  const [loaded, setLoaded] = useState<{ events: MatchEvent[]; performances: Performance[] } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const get = async (what: string) => {
      const res = await authFetch(apiUrl(`/api/matches/${match.id}/${what}`));
      if (!res.ok) throw new Error();
      return res.json();
    };
    // the ratings are an extra: without them the match still plays
    Promise.all([get("events"), get("performances").catch(() => [])])
      .then(([events, performances]) => { if (!cancelled) setLoaded({ events, performances }); })
      .catch(() => { if (!cancelled) { setFailed(true); setLoaded({ events: [], performances: [] }); } });
    return () => { cancelled = true; };
  }, [authFetch, match.id]);
  if (!loaded) return <Skeleton />;
  return <MatchCentre match={match} club={club} {...loaded} failed={failed} />;
}

const FULL_TIME = 90;
const REPLAY_SECONDS = 24;
const GOAL_SECONDS = 1.5;
// the clock runs on a little, so a last-minute goal gets its moment before the final whistle
const END = FULL_TIME + 6;

function MatchCentre({ match, club, events, performances, failed }: { match: Match; club: Club; events: MatchEvent[]; performances: Performance[]; failed: boolean }) {
  const me = club.squad.id;
  const league = club.privateLeagues.find((l) => l.id === match.privateLeagueId);
  const round = findFixture(club, (f) => f.match?.id === match.id);
  const playing = match.homeSquad.id === me || match.awaySquad.id === me;
  const view = fromMySide(match, me);
  const sided = useMemo(() => withSides(match, events, me, new Set(club.players.map((p) => p.player.id))), [match, events, me, club.players]);
  const ordered = useMemo(() => sided ?? [...events].sort((a, b) => a.minute - b.minute), [sided, events]);
  // a match is played out the first time it is opened; after that the result shows straight away
  const [minute, setMinute] = useState(() => (failed || isWatched(match.id) ? END : 0));
  const [running, setRunning] = useState(() => !failed && !isWatched(match.id));
  const [speed, setSpeed] = useState(1);
  const clock = useRef(minute);

  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      clock.current = Math.min(END, clock.current + ((now - last) / 1000) * (FULL_TIME / REPLAY_SECONDS) * speed);
      last = now;
      setMinute(clock.current);
      if (clock.current >= END) { setRunning(false); markWatched(match.id); }
      else frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [running, speed, match.id]);

  const over = minute >= END;
  const shown = ordered.filter((e) => e.minute <= minute);
  const count = (home: boolean) => sided?.filter((e) => e.eventType === "GOAL" && e.homeSide === home && e.minute <= minute).length ?? 0;
  const known = over || sided !== null;
  const score: [number | string, number | string] = over ? [match.homeScore, match.awayScore] : known ? [count(true), count(false)] : ["?", "?"];

  const skip = () => { clock.current = END; setMinute(END); setRunning(false); markWatched(match.id); };
  const replay = () => { clock.current = 0; setMinute(0); setRunning(true); };

  // a goal takes over the scoreboard for a moment while the match is playing
  const goal = running ? ordered.findLast((e) => e.eventType === "GOAL" && e.minute <= minute && minute - e.minute < GOAL_SECONDS * speed * (FULL_TIME / REPLAY_SECONDS)) : undefined;
  const winner = !over || match.homeScore === match.awayScore ? null : match.homeScore > match.awayScore ? "home" : "away";

  const team = (side: "home" | "away") => {
    const squad = side === "home" ? match.homeSquad : match.awaySquad;
    const look = !winner ? "" : winner === side ? "scale-115" : "scale-90 opacity-60 grayscale";
    return (
      <div className={`flex min-w-0 flex-col items-center gap-3 text-center ${side === "home" ? "sm:flex-row-reverse sm:text-right" : "sm:flex-row sm:text-left"}`}>
        <div className={`transition duration-700 ${look}`}><Crest name={squad.user.username} size={72} /></div>
        <div className="min-w-0 max-w-full"><Link href={`/managers/${squad.id}`} className="block truncate font-display text-2xl font-bold hover:text-turf sm:text-4xl">{squad.user.username}</Link><div className="text-dim">{[squad.id === me && "You", winner === side && (squad.id === me ? "winners" : "Winners")].filter(Boolean).join(", ")}&nbsp;</div></div>
      </div>
    );
  };

  return (
    <Page>
      <div className="mb-4 flex items-center justify-between gap-4"><Link href={match.playOff ? "/rivalry" : league ? `/leagues/${league.id}` : match.type && !match.privateLeagueId ? "/fixtures" : "/matches"} className="link">{match.playOff ? `Season ${match.playOff} play-off` : league ? league.name : match.type && !match.privateLeagueId ? "All fixtures" : "All matches"}</Link><span className="flex items-center gap-3 text-dim">{match.playOff ? "Champions' play-off" : round ? roundName(round.fixture, round.league) : match.gameweek && `Gameweek ${match.gameweek}`}<Kind match={match} /></span></div>
      <section className="panel relative overflow-hidden">
        {/* at full time the scoreboard takes the winner's colours, from their side */}
        <div className={`absolute inset-0 transition-opacity duration-1000 ${winner ? "opacity-35" : "opacity-0"}`} aria-hidden="true"
          style={winner ? { background: `linear-gradient(${winner === "home" ? "100deg" : "260deg"}, ${crestColours((winner === "home" ? match.homeSquad : match.awaySquad).user.username)[0]}, transparent 55%)` } : undefined} />
        {goal && (
          <div key={goal.id} className={`goal-wipe pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center px-4 text-center ${(goal.homeSide ? match.homeSquad : match.awaySquad).id === me ? "bg-turf text-on-turf" : "bg-raised text-ink"}`} style={{ "--wipe": `${GOAL_SECONDS}s` } as React.CSSProperties} aria-hidden="true">
            <span className="font-display text-[clamp(4rem,14vw,9rem)] font-extrabold leading-[0.85]">Goal</span>
            <span className="max-w-full truncate font-display text-3xl font-bold">{goal.player.name}, {goal.minute}&apos;</span>
            {goal.homeSide !== null && <span className="font-semibold">{(goal.homeSide ? match.homeSquad : match.awaySquad).user.username}</span>}
          </div>
        )}
        <h1 className="sr-only">{match.homeSquad.user.username} against {match.awaySquad.user.username}</h1>
        <div className="relative grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-4 pb-6 pt-8 sm:gap-8 sm:px-8">
          {team("home")}
          <div className="text-center">
            <div className="flex items-center justify-center gap-3 font-display text-[clamp(4rem,12vw,9rem)] font-extrabold leading-[0.8]">
              <span key={`h${score[0]}`} className="goal-in">{score[0]}</span><span className="text-[0.5em] text-dim">&ndash;</span><span key={`a${score[1]}`} className="goal-in">{score[1]}</span>
            </div>
            <div className="mt-5 font-display text-2xl font-bold text-turf">{over ? "Full time" : `${Math.min(FULL_TIME, Math.floor(minute))}'`}</div>
          </div>
          {team("away")}
        </div>

        {sided && (
          <div className="relative grid min-h-7 grid-cols-2 gap-8 px-5 text-sm sm:px-8 sm:text-base">
            <Scorers events={shown.filter((e) => e.homeSide)} className="text-right" /><Scorers events={shown.filter((e) => !e.homeSide)} />
          </div>
        )}

        <div className="relative px-5 pb-6 sm:px-8">
          <div className="relative h-20" aria-hidden="true">
            <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-raised"><div className="h-full origin-left bg-turf" style={{ transform: `scaleX(${Math.min(1, minute / FULL_TIME)})` }} /></div>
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

      {over && match.type && playing && <Why match={match} home={view.home} outcome={view.outcome} />}
      {over && performances.length > 0 && <Performances match={match} performances={performances} />}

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
                  <span className="block text-sm text-dim">{{ GOAL: "Goal", YELLOW_CARD: "Yellow card", RED_CARD: "Red card" }[e.eventType]}{e.homeSide !== null && ` for ${(e.homeSide ? match.homeSquad : match.awaySquad).user.username}`}{e.assistPlayer && `, set up by ${e.assistPlayer.name}`}</span></span>
              </li>
            ))}
          </ol>
          {!sided && !failed && events.length > 0 && <p className="mt-3 text-sm text-dim">This match is too old to show which side each player was on.</p>}
        </Panel>
        {over && playing && <Aftermath match={match} club={club} performances={performances} outcome={view.outcome} />}
      </div>
    </Page>
  );
}

function EventMark({ type }: { type: MatchEvent["eventType"] }) {
  if (type === "GOAL") return <span className="grid size-6 place-items-center rounded-full bg-turf text-on-turf"><Icon name="ball" size={18} /></span>;
  return <span className="grid size-6 place-items-center"><span className={`h-5 w-3.5 rounded-sm ${type === "RED_CARD" ? "bg-down" : "bg-level"}`} /></span>;
}

/** One side's goalscorers, each with the minutes he scored in. */
function Scorers({ events, className = "" }: { events: MatchEvent[]; className?: string }) {
  const goals = new Map<number, { name: string; minutes: number[] }>();
  for (const e of events) {
    if (e.eventType !== "GOAL") continue;
    const scorer = goals.get(e.player.id) ?? { name: e.player.name, minutes: [] };
    scorer.minutes.push(e.minute);
    goals.set(e.player.id, scorer);
  }
  return <ul className={`min-w-0 ${className}`}>{[...goals].map(([id, g]) => <li key={id} className="feed-in truncate"><span className="font-semibold">{g.name}</span> <span className="text-dim">{g.minutes.map((m) => `${m}'`).join(", ")}</span></li>)}</ul>;
}

/** The player of the match and the next best. The backend sends them best first. */
function Performances({ match, performances: [best, ...rest] }: { match: Match; performances: Performance[] }) {
  const did = (p: Performance) => [p.goals && `${p.goals} ${p.goals === 1 ? "goal" : "goals"}`, p.assists && `${p.assists} ${p.assists === 1 ? "assist" : "assists"}`, p.gameweekPoints != null && `${p.gameweekPoints} real ${p.gameweekPoints === 1 ? "point" : "points"}`].filter(Boolean).join(", ") || getPositionLabel(p.player.positionId);
  const side = (p: Performance) => (p.homeSide ? match.homeSquad : match.awaySquad).user.username;
  const rating = (p: Performance) => Number(p.rating).toFixed(1);
  return (
    <section className="panel feed-in mt-4 grid overflow-hidden md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]" aria-label="Player ratings">
      <div className="flex items-center gap-5 border-line p-5 max-md:border-b md:border-r">
        <Shirt club={best.player.team.shortName} size={92} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-turf">Player of the match</p>
          <h2 className="mt-1 break-words !text-3xl">{best.player.name}{best.captain && " (c)"}</h2>
          <p className="mt-1 text-dim">{did(best)}, {side(best)}</p>
        </div>
        <span className="pop-in font-display text-6xl font-extrabold">{rating(best)}</span>
      </div>
      <ol className="px-5 py-2">
        {rest.slice(0, 4).map((p) => (
          <li key={`${p.homeSide}-${p.player.id}`} className="flex items-center gap-3 border-t border-line py-2 first:border-t-0">
            <Shirt club={p.player.team.shortName} size={30} />
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{p.player.name}{p.captain && " (c)"}</span><span className="block truncate text-sm text-dim">{did(p)}, {side(p)}</span></span>
            <span className="font-display text-2xl font-bold">{rating(p)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Where a league result came from: each attack against the defence it faced, with both game plans now in the open. */
function Why({ match, home, outcome }: { match: Match; home: boolean; outcome: "W" | "D" | "L" }) {
  const type = match.type!;
  const [mine, theirs] = home
    ? [{ attack: match.homeAttack!, defence: match.homeDefense!, plan: match.homePlan!, goals: match.homeScore }, { attack: match.awayAttack!, defence: match.awayDefense!, plan: match.awayPlan!, goals: match.awayScore }]
    : [{ attack: match.awayAttack!, defence: match.awayDefense!, plan: match.awayPlan!, goals: match.awayScore }, { attack: match.homeAttack!, defence: match.homeDefense!, plan: match.homePlan!, goals: match.homeScore }];
  const expected = [worth(type, mine.attack, theirs.defence), worth(type, theirs.attack, mine.defence)];
  const gap = expected[0] - expected[1];
  const luck = type === "GAMEWEEK" ? "No luck involved: the same points would give the same score every time."
    : outcome === "W" && gap < -0.2 ? "They had the stronger side on paper, so luck was with you."
    : outcome === "L" && gap > 0.2 ? "You had the stronger side on paper, so luck was against you."
    : Math.abs(gap) <= 0.2 ? "There was almost nothing between the sides on paper."
    : outcome === "D" ? `${gap > 0 ? "You" : "They"} had the stronger side on paper, but a draw it was.` : "The stronger side on paper won.";
  const row = (who: string, attack: number, defence: number, value: number, goals: number) => (
    <tr>
      <td className="w-full"><span className="block font-semibold">{who}</span><span className="text-sm text-dim">{type === "SEASON" ? "Worth" : "Comes to"} {value.toFixed(type === "SEASON" ? 1 : 2)} {type === "SEASON" ? "goals on average" : "goals, rounded"}</span></td>
      <td className="num font-display text-2xl font-bold">{attack.toFixed(1)}</td><td className="num font-display text-2xl font-bold">{defence.toFixed(1)}</td><td className="num kind font-display text-3xl font-extrabold">{goals}</td>
    </tr>
  );
  return (
    <section data-kind={type} className="panel kind-card feed-in mt-4 grid gap-x-8 gap-y-4 p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]" aria-label="Why it finished this way">
      <div>
        <h2 className="!text-3xl">Why {{ W: "you won", D: "it was a draw", L: "you lost" }[outcome]}</h2>
        <p className="mt-1 font-semibold">{MATCH_TYPES[type].rule}</p>
        <p className="mt-2 text-dim">{type === "SEASON" ? "Attack is goals and assists, defence is clean sheets less goals let in, both averaged over the players who count and moved by club form." : "Attack and defence are the real points your players in those positions averaged that gameweek."}</p>
        <p className="mt-2 text-dim">{luck}</p>
      </div>
      <div className="min-w-0">
        <table className="data">
          <thead><tr><th></th><th className="num">Attack</th><th className="num">v Defence</th><th className="num">Goals</th></tr></thead>
          <tbody>{row("Your attack", mine.attack, theirs.defence, expected[0], mine.goals)}{row("Their attack", theirs.attack, mine.defence, expected[1], theirs.goals)}</tbody>
        </table>
        <p className="mt-2 text-sm text-dim">Game plans are included: you played <strong className="text-ink">{PLANS[mine.plan].name}</strong>, they played <strong className="text-ink">{PLANS[theirs.plan].name}</strong>.</p>
      </div>
    </section>
  );
}

function Aftermath({ match, club, performances, outcome }: { match: Match; club: Club; performances: Performance[]; outcome: "W" | "D" | "L" }) {
  const { home } = fromMySide(match, club.squad.id);
  const points = { W: 3, D: 1, L: 0 }[outcome];
  const league = club.privateLeagues.find((l) => l.id === match.privateLeagueId);
  // a private league's table belongs to its newest season, which may not be the one this match was in
  const table = league ? (league.season?.fixtures.some((f) => f.match?.id === match.id) ? league.season.table : undefined) : match.privateLeagueId ? undefined : club.league?.joined ? club.league.table : undefined;
  const place = (table?.findIndex((r) => r.squadId === club.squad.id) ?? -1) + 1;
  const changes = performances.filter((p) => p.homeSide === home && Number(p.priceChange)).map((p) => ({ player: p.player, change: Number(p.priceChange) })).sort((a, b) => b.change - a.change);
  return (
    <div className="grid gap-4">
      <Panel title={{ W: "You won", D: "You drew", L: "You lost" }[outcome]} action={match.type && <span className="font-display text-2xl font-bold text-turf">{points ? `+${points} ${points === 1 ? "point" : "points"}` : "No points"}</span>}>
        <p className="text-dim">{match.playOff ? <><Link href="/rivalry" className="link">See the play-off table</Link></> : match.type ? match.privateLeagueId && !league ? "This match was in a private league you've since left." : <>{place > 0 && `You're ${ordinal(place)} in ${league ? league.name : "the league"} now. `}<Link href={league ? `/leagues/${league.id}` : "/league"} className="link">See the table</Link></> : match.league ? "This match was part of the old league, before the sides were formed." : "Friendlies don't affect the league table."}</p>
      </Panel>
      <Panel title="Player prices">
        {changes.length ? (
          <ul>{changes.map((c) => <li key={c.player.id} className="flex items-center justify-between gap-4 border-t border-line py-2.5 first:border-t-0"><span className="min-w-0 truncate font-semibold">{c.player.name}</span><Change value={c.change} /></li>)}</ul>
        ) : <p className="text-dim">{match.pricesUpdated ? performances.length ? "None of your starters' prices changed." : "This match moved player prices." : match.playOff ? "Play-off matches don't move prices." : match.privateLeagueId ? "Private leagues don't move prices." : match.league ? "This match didn't move any prices." : "Friendlies don't move prices."}</p>}
      </Panel>
    </div>
  );
}
