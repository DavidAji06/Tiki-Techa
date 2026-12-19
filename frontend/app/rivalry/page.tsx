"use client";

import Link from "next/link";
import ClubGate from "@/components/ClubGate";
import ColoursBadge from "@/components/ColoursBadge";
import Crest from "@/components/Crest";
import { DemoSkip, MatchCard } from "@/components/GameweekPanel";
import Icon from "@/components/Icon";
import LeagueTable from "@/components/LeagueTable";
import LeagueTabs from "@/components/LeagueTabs";
import { AiTag } from "@/components/MatchType";
import { EmptyState, Page, Panel } from "@/components/ui";
import { useAccount } from "@/context/AccountContext";
import { Club } from "@/context/ClubContext";
import { COLOURS, COLOUR_KEYS, Colours } from "@/lib/colours";
import { whenText } from "@/lib/privateLeagues";
import { average } from "@/lib/seasons";
import { Honour, PlayOff, SeasonReview } from "@/types/season";

export default function RivalryPage() {
  return <ClubGate title="Rivalry">{(club) => <Rivalry club={club} />}</ClubGate>;
}

function Rivalry({ club }: { club: Club }) {
  const { colours } = useAccount();
  const mine = colours ?? club.league?.colours ?? null;
  const seasons = club.seasons?.seasons ?? [];
  // until the new season has counted a gameweek, the one just finished is the news
  const started = (s: SeasonReview) => s.sides.some((x) => x.gameweeks > 0);
  const current = seasons[0] && !started(seasons[0]) && seasons[1]?.finished ? seasons[1] : seasons[0];
  const upcoming = current !== seasons[0] ? seasons[0] : null;
  const latest = seasons.find((s) => s.playOff);
  if (!current) return (
    <Page>
      <LeagueTabs current="rivalry" colours={mine} />
      <h1 className="mb-6">Tempo v Riot v Bastion</h1>
      <Panel><EmptyState title={club.seasons ? "No season has started yet" : "The seasons couldn't be loaded"}>{club.seasons ? "The sides are compared as soon as the first gameweek has been played." : "The game server isn't answering. Try again in a moment."}</EmptyState></Panel>
    </Page>
  );
  return (
    <Page>
      <LeagueTabs current="rivalry" colours={mine} />
      <header className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-4">
        <div className="flex gap-1.5" aria-hidden="true">{COLOUR_KEYS.map((c) => <ColoursBadge key={c} colours={c} size={52} />)}</div>
        <div className="min-w-0 flex-1 basis-72">
          <h1>Tempo v Riot v Bastion</h1>
          <p className="mt-2 max-w-[64ch] text-dim">Season {current.number}, gameweeks {current.firstGameweek} to {current.lastGameweek}{current.finished && ", is over"}. Which side picks the best XIs? Every gameweek, the real points each manager&apos;s XI scored, averaged for each side.</p>
          {upcoming && <p className="mt-1 text-sm text-dim">Season {upcoming.number} starts with gameweek {upcoming.firstGameweek}. Its table appears here once that gameweek has been counted.</p>}
        </div>
        {!current.finished && <DemoSkip to="end" />}
      </header>
      <Sides season={current} mine={mine} />
      <Champions season={current} club={club} />
      {latest && <PlayOffSection season={latest} playOff={latest.playOff!} club={club} />}
      <RollOfHonour honours={club.seasons?.honours ?? []} />
    </Page>
  );
}

function Sides({ season, mine }: { season: SeasonReview; mine: Colours | null }) {
  const gameweeks = Math.max(0, ...season.sides.map((s) => s.gameweeks));
  return (
    <section className="panel overflow-hidden" aria-label="The sides">
      <div className="overflow-x-auto">
        <table className="data">
          <thead><tr><th className="num">#</th><th>Side</th><th className="num max-sm:hidden">Gameweeks won</th><th className="num max-sm:hidden">Last gameweek</th><th className="num">Average</th></tr></thead>
          <tbody>
            {season.sides.map((s, i) => (
              <tr key={s.colours} data-colours={s.colours} aria-current={s.colours === mine || undefined} className={s.colours === mine ? "bg-raised" : ""}>
                <td className="num font-display text-2xl font-bold">{s.average === null ? "" : i + 1}</td>
                <td className="w-full">
                  <span className="flex items-center gap-3">
                    <ColoursBadge colours={s.colours} size={40} />
                    <span className="min-w-0">
                      <span className="block font-display text-2xl font-bold text-turf">{COLOURS[s.colours].name}</span>
                      <span className="block text-sm text-dim">{s.colours === mine && "Your side. "}{!s.managers ? "Nothing counted yet" : s.ai ? `${s.managers} AI managers, until a real one plays` : `${s.managers} ${s.managers === 1 ? "manager" : "managers"}`}</span>
                    </span>
                  </span>
                </td>
                <td className="num max-sm:hidden">{s.gameweeksWon}</td>
                <td className="num text-dim max-sm:hidden">{average(s.lastGameweek)}</td>
                <td className="num font-display text-3xl font-extrabold">{average(s.average)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line px-5 py-3 text-sm text-dim">
        {gameweeks ? `Real points per manager per gameweek, over ${gameweeks} ${gameweeks === 1 ? "gameweek" : "gameweeks"}. ` : "A gameweek counts once its Gameweek Matches have been played. "}
        Real managers count, so a side with none yet is judged by its AI managers. League points can&apos;t compare the sides: every league match is between two managers of the same side.
      </p>
    </section>
  );
}

function Champions({ season, club }: { season: SeasonReview; club: Club }) {
  if (!season.champions.length) return null;
  return (
    <section className="mt-6" aria-label={season.finished ? "Champions" : "Leading the race"}>
      <h2 className="mb-3">{season.finished ? `Season ${season.number} champions` : "Leading the race"}</h2>
      <div className="grid gap-4 md:grid-cols-3">
        {season.champions.map((c) => (
          <Link key={c.colours} href={`/managers/${c.squadId}`} data-colours={c.colours} className="panel flex min-w-0 items-center gap-4 p-5 hover:border-turf">
            <Crest name={c.username} size={64} colours={c.colours} />
            <span className="min-w-0">
              <span className="flex items-center gap-2 text-sm font-semibold text-turf">{c.decided && <Icon name="season" size={14} />}{COLOURS[c.colours].name}{c.decided ? " champion" : ""}</span>
              <span className="flex items-center gap-2"><span className="truncate font-display text-2xl font-bold">{c.squadId === club.squad.id ? "You" : c.username}</span>{c.ai && <AiTag />}</span>
              <span className="block text-sm text-dim">{c.points} points from {c.played} {c.played === 1 ? "match" : "matches"}</span>
            </span>
          </Link>
        ))}
      </div>
      {!season.finished && <p className="mt-3 max-w-[80ch] text-dim">At the end of the season, the best real manager in each side&apos;s first division is its champion, even if an AI manager finishes above them. The three champions then play each other.</p>}
    </section>
  );
}

function PlayOffSection({ season, playOff, club }: { season: SeasonReview; playOff: PlayOff; club: Club }) {
  const me = club.squad.id;
  const next = playOff.mine.find((f) => !f.match);
  const side = (id: number) => season.champions.find((c) => c.squadId === id)?.colours ?? null;
  const winner = season.champions.find((c) => c.squadId === playOff.championSquadId);
  return (
    <section className="mt-6" aria-label="Champions' play-off">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <h2>Season {season.number} play-off</h2>
        {!playOff.finished && <DemoSkip to="playoff" />}
      </div>
      {winner && (
        <div data-colours={winner.colours} className="panel mb-4 flex flex-wrap items-center gap-x-6 gap-y-4 border-turf p-5 sm:p-7">
          <Crest name={winner.username} size={92} colours={winner.colours} />
          <div className="min-w-0 flex-1 basis-64">
            <p className="flex items-center gap-2 font-semibold text-turf"><Icon name="season" size={18} />Winner of the season {season.number} play-off</p>
            <h3 className="truncate pb-1 !text-5xl !font-extrabold">{winner.squadId === me ? "You won it" : winner.username}</h3>
            <p className="text-dim">For {COLOURS[winner.colours].name}, the best of the three champions.</p>
          </div>
        </div>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="grid min-w-0 gap-4">
          {next && <section className="panel overflow-hidden" aria-label="Your next play-off match"><MatchCard fixture={next} club={club} table={playOff.table} /></section>}
          <section className="panel overflow-hidden" aria-label="Play-off table"><LeagueTable rows={playOff.table} mySquadId={me} full name={`playoff-${season.number}`} championSquadId={playOff.championSquadId} /></section>
        </div>
        {playOff.fixtures.length > 0 && (
          <Panel title="Three evenings" flush>
            <ol>
              {playOff.fixtures.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line px-5 py-3">
                  <span className="w-32 shrink-0 max-sm:w-full"><span className="block font-display text-xl font-bold">Evening {f.matchday}</span><span className="block text-sm text-dim">{whenText(f.kickoff)}</span></span>
                  <span className="flex min-w-0 flex-1 items-center justify-end gap-2 text-right"><span className="truncate font-semibold">{f.homeSquadId === me ? "You" : f.homeUsername}</span><Crest name={f.homeUsername} size={28} colours={side(f.homeSquadId)} /></span>
                  {f.match ? <Link href={`/matches/${f.match.id}`} className="whitespace-nowrap font-display text-2xl font-bold hover:text-turf">{f.match.homeScore}&ndash;{f.match.awayScore}</Link> : <span className="px-2 text-dim">{f.locked ? "Playing" : "v"}</span>}
                  <span className="flex min-w-0 flex-1 items-center gap-2"><Crest name={f.awayUsername} size={28} colours={side(f.awaySquadId)} /><span className="truncate font-semibold">{f.awaySquadId === me ? "You" : f.awayUsername}</span></span>
                </li>
              ))}
            </ol>
          </Panel>
        )}
      </div>
      {!playOff.finished && <p className="mt-3 max-w-[80ch] text-dim">One Season Match an evening at 8pm UK time. Most points wins, then goal difference, then goals scored, then the better league record. It&apos;s for the honour: these matches don&apos;t move prices or count towards club form.</p>}
    </section>
  );
}

function RollOfHonour({ honours }: { honours: Honour[] }) {
  const seasons = [...new Set(honours.map((h) => h.season))];
  if (!seasons.length) return null;
  return (
    <Panel title="Roll of honour" flush className="mt-6">
      <div className="overflow-x-auto">
        <table className="data">
          <thead><tr><th>Season</th>{COLOUR_KEYS.map((c) => <th key={c}><span className="flex items-center gap-2"><ColoursBadge colours={c} size={20} />{COLOURS[c].name}</span></th>)}<th>Play-off</th></tr></thead>
          <tbody>
            {seasons.map((n) => (
              <tr key={n}>
                <td className="font-display text-xl font-bold">{n}</td>
                {[...COLOUR_KEYS, null].map((c) => {
                  const h = honours.find((x) => x.season === n && x.colours === c);
                  return (
                    <td key={c ?? "play-off"}>
                      {h ? <Link href={`/managers/${h.squadId}`} className="flex min-w-0 items-center gap-2 hover:text-turf"><Crest name={h.username} size={26} /><span className="truncate font-semibold">{h.username}</span>{h.ai && <AiTag />}</Link> : <span className="text-dim">To come</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
