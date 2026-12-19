"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import ClubGate from "@/components/ClubGate";
import ColoursBadge from "@/components/ColoursBadge";
import Icon from "@/components/Icon";
import Crest from "@/components/Crest";
import { TypeTag } from "@/components/MatchType";
import { Pitch, PlayerToken } from "@/components/Pitch";
import Ratings from "@/components/Ratings";
import { useMomentum } from "@/components/fx/useMomentum";
import { EmptyState, Page, Panel, Skeleton } from "@/components/ui";
import { usePlay } from "@/components/usePlay";
import { useAuth } from "@/context/AuthContext";
import { Club } from "@/context/ClubContext";
import { AI_LEVELS } from "@/lib/ai";
import { apiUrl, formatPrice } from "@/lib/api";
import { COLOURS } from "@/lib/colours";
import { formation, ordinal } from "@/lib/positions";
import { titleName, titlesOf } from "@/lib/seasons";
import { SquadDetail } from "@/types/squad";

export default function ManagerPage() {
  const id = Number(useParams<{ id: string }>().id);
  return <ClubGate title="Manager">{(club) => <Loader key={id} id={id} club={club} />}</ClubGate>;
}

function Loader({ id, club }: { id: number; club: Club }) {
  const { authFetch } = useAuth();
  const [detail, setDetail] = useState<SquadDetail | "missing" | "failed" | null>(Number.isInteger(id) ? null : "missing");
  useEffect(() => {
    if (!Number.isInteger(id)) return;
    let cancelled = false;
    authFetch(apiUrl(`/api/squads/${id}`))
      .then(async (res) => (res.status === 404 ? "missing" : res.ok ? ((await res.json()) as SquadDetail) : "failed"))
      .catch(() => "failed" as const)
      .then((result) => { if (!cancelled) setDetail(result); });
    return () => { cancelled = true; };
  }, [authFetch, id]);

  if (!detail) return <Skeleton />;
  if (detail === "missing" || detail === "failed") return (
    <Page><Panel>
      <EmptyState title={detail === "missing" ? "There's no manager here" : "This squad couldn't be loaded"} action={<Link href="/matches" className="btn">See all managers</Link>}>
        {detail === "missing" ? "They may have left, or the link is wrong." : "The game server isn't answering. Try again in a moment."}
      </EmptyState>
    </Panel></Page>
  );
  return <Manager detail={detail} club={club} />;
}

function Manager({ detail: { summary, players }, club }: { detail: SquadDetail; club: Club }) {
  const { play, playing, error } = usePlay(club);
  const momentum = useMomentum<number>();
  const mine = club.squads.find((s) => s.id === club.squad.id);
  const isMe = summary.id === club.squad.id;
  const starters = players.filter((p) => p.starting).map((p) => p.player);
  const bench = players.filter((p) => !p.starting).map((p) => p.player).sort((a, b) => a.positionId - b.positionId);
  const value = players.reduce((n, p) => n + Number(p.player.nowCost), 0);
  const position = (club.league?.table.findIndex((r) => r.squadId === summary.id) ?? -1) + 1;
  const toPlay = club.league?.fixtures.filter((f) => f.opponentSquadId === summary.id && !f.match) ?? [];
  const opponent = { squadId: summary.id, username: summary.username, ai: summary.ai };
  const canPlay = summary.readyToPlay && Boolean(mine?.readyToPlay) && !playing;
  const captain = players.find((p) => p.captain)?.player.id;
  const titles = titlesOf(club.seasons?.honours, summary.username);
  const token = (p: (typeof starters)[number]) => <PlayerToken player={p} momentum={momentum} size={50} note={formatPrice(p.nowCost)} card={{ captain: p.id === captain }} />;

  return (
    <Page>
      <header className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-4">
        <Crest name={summary.username} size={96} colours={summary.colours} />
        <div className="min-w-0">
          <h1 className="break-words">{summary.username}</h1>
          {summary.colours && <p data-colours={summary.colours} className="mt-2 flex items-center gap-2 font-semibold text-turf"><ColoursBadge colours={summary.colours} size={24} />{COLOURS[summary.colours].name}</p>}
          {titles.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Titles">
              {titles.map((h) => <li key={`${h.season}-${h.colours}`} data-colours={h.colours ?? undefined} className="flex items-center gap-1.5 rounded-md bg-raised px-2.5 py-1 text-sm font-semibold"><Icon name="season" size={14} className="text-[#f2c94c]" />{titleName(h)}, season {h.season}</li>)}
            </ul>
          )}
          <p className="mt-2 max-w-[52ch] text-dim">
            {summary.inLeagues ? `AI manager${position ? `, ${ordinal(position)} in your league` : ""}. Holds a league place until a real manager takes over.` : summary.difficulty ? `${AI_LEVELS[summary.difficulty].label} AI manager. ${AI_LEVELS[summary.difficulty].blurb}` : isMe ? "This is how other managers see you." : position ? `${ordinal(position)} in your league` : "Not in your league"}
          </p>
        </div>
      </header>
      {error && <p role="alert" className="mb-4 text-down">{error}</p>}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        {summary.readyToPlay ? <Pitch players={starters} className="h-[36rem]" token={token} /> : (
          <Panel><EmptyState title="Still building">{players.length ? `${players.length} of 15 players signed, and no full starting XI yet.` : "No players signed yet."}</EmptyState></Panel>
        )}
        <div className="grid gap-4">
          {!isMe && (
            <Panel title="Play them">
              <div className="grid gap-2">
                {toPlay.map((f) => <Link key={f.id} href={`/fixtures/${f.id}`} className="btn btn-quiet !justify-between"><TypeTag type={f.type} />Gameweek {f.gameweek}, {f.home ? "home" : "away"}</Link>)}
                <button className="btn" disabled={!canPlay} onClick={(e) => play(e, opponent)}>Play friendly</button>
              </div>
              <p className="mt-3 text-sm text-dim">
                {!mine?.readyToPlay ? "You need a full starting XI before you can play." : "Friendlies don't earn points or move prices."}
              </p>
            </Panel>
          )}
          {summary.readyToPlay && mine?.readyToPlay && !isMe && <Panel title="How you compare"><Ratings mine={mine} theirs={summary} /></Panel>}
          <section className="panel px-3 py-4" aria-label="Bench">
            <div className="flex items-baseline justify-between px-2"><h2>Bench</h2><span className="text-dim">{starters.length === 11 && `${formation(starters.map((p) => p.positionId))}, `}{formatPrice(value)} squad</span></div>
            {bench.length ? <div className="mt-2 grid grid-cols-4">{bench.map((p) => <div key={p.id} className="flex min-w-0 justify-center">{token(p)}</div>)}</div> : <p className="px-2 pt-2 text-dim">Nobody on the bench.</p>}
          </section>
        </div>
      </div>
    </Page>
  );
}
