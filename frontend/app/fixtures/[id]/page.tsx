"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import ClubGate from "@/components/ClubGate";
import { PlanPicker, TypeTag, WhatCounts } from "@/components/MatchType";
import { EmptyState, Form, Page, Panel, Skeleton } from "@/components/ui";
import { Backdrop, FaceOff, Formations, standing } from "@/components/Versus";
import { useAuth } from "@/context/AuthContext";
import { Club } from "@/context/ClubContext";
import { apiUrl } from "@/lib/api";
import { stakes } from "@/lib/league";
import { MATCH_TYPES, deadlineText, kickOffText } from "@/lib/matchTypes";
import { ordinal } from "@/lib/positions";
import { findFixture, roundName } from "@/lib/privateLeagues";
import { FixturePreview, LeagueFixture, PreviewSide, PrivateLeague } from "@/types/league";
import { PlayOff } from "@/types/season";
import { HeadToHead } from "@/types/match";

export default function FixturePage() {
  const id = Number(useParams<{ id: string }>().id);
  return (
    <ClubGate title="Fixture">
      {(club) => {
        const found = findFixture(club, (f) => f.id === id);
        if (!found) return <Page><Panel><EmptyState title="Fixture not found" action={<Link href="/fixtures" className="btn">See my fixtures</Link>}>It isn&apos;t one of your matches this season.</EmptyState></Panel></Page>;
        // locking replaces both lineups, so the match-up is loaded again
        return <MatchUp key={`${id}-${found.fixture.locked}`} {...found} club={club} />;
      }}
    </ClubGate>
  );
}

/** The screen before a league match: both XIs, the number that counts for each player, and my game plan. */
function MatchUp({ fixture, league, playOff, club }: { fixture: LeagueFixture; league: PrivateLeague | null; playOff: { season: number; playOff: PlayOff } | null; club: Club }) {
  const { authFetch } = useAuth();
  const [preview, setPreview] = useState<FixturePreview | "failed" | null>(null);
  const [record, setRecord] = useState<HeadToHead | null>(null);
  useEffect(() => {
    let cancelled = false;
    const get = (path: string) => authFetch(apiUrl(path)).then((res) => (res.ok ? res.json() : null)).catch(() => null);
    get(`/api/league/fixtures/${fixture.id}`).then((p) => { if (!cancelled) setPreview(p ?? "failed"); });
    get(`/api/matches/head-to-head/${fixture.opponentSquadId}`).then((r) => { if (!cancelled) setRecord(r); });
    return () => { cancelled = true; };
  }, [authFetch, fixture.id, fixture.opponentSquadId]);

  if (!preview) return <Skeleton />;
  if (preview === "failed") return <Page><Panel><EmptyState title="The match-up couldn't be loaded" action={<Link href="/fixtures" className="btn">See my fixtures</Link>}>The game server isn&apos;t answering. Try again in a moment.</EmptyState></Panel></Page>;

  const { type } = fixture;
  const [mine, theirs] = fixture.home ? [preview.home, preview.away] : [preview.away, preview.home];
  // before the gameweek starts nobody has scored any of its points
  const numbers = type === "SEASON" || fixture.locked;
  const xi = (side: PreviewSide) => side.xi.map((s) => ({ ...s, number: numbers ? String(s.number) : undefined }));
  const table = playOff ? playOff.playOff.table : (league ? league.season : club.league)!.table;
  const names = (side: PreviewSide) => ({ name: side.username, note: side === mine ? "You" : `${standing(table, side.squadId)}${side.ai ? ", AI manager" : ""}` });
  const ride = stakes(table, club.squad.id, fixture.opponentSquadId);
  const meetings = record ? record.won + record.drawn + record.lost : 0;
  const inForm = mine.xi.filter((s) => s.clubForm).sort((a, b) => Math.abs(b.clubForm) - Math.abs(a.clubForm)).slice(0, 4);

  return (
    <div data-kind={type} className="relative overflow-clip">
      <Backdrop left={preview.home.username} right={preview.away.username} />
      <div className="relative"><Page>
        <div className="mb-4 flex items-center justify-between gap-4"><Link href={playOff ? "/rivalry" : league ? `/leagues/${league.id}` : "/fixtures"} className="link">{playOff ? `Season ${playOff.season} play-off` : league ? league.name : "All fixtures"}</Link><span className="text-dim">{playOff ? `Evening ${fixture.gameweek}` : roundName(fixture, league)}</span></div>
        <div className="text-center">
          <h1 className="sr-only">{MATCH_TYPES[type].name} against {fixture.opponentUsername}</h1>
          <TypeTag type={type} large />
          <p className="font-semibold">{MATCH_TYPES[type].rule}</p>
          <p className="text-dim">{fixture.match ? "This match has been played." : kickOffText(fixture)}</p>
        </div>
        <div className="mx-auto max-w-5xl">
          <FaceOff left={names(preview.home)} right={names(preview.away)} />
          <Formations left={xi(preview.home)} right={xi(preview.away)} />
          <p className="mt-1 text-center text-sm text-dim">
            {type === "SEASON" ? "Numbers show goals and assists for attackers, clean sheets for keepers and defenders."
              : numbers ? "Numbers show the real points each player has scored this gameweek so far." : "Once the gameweek starts, each shirt shows the real points that player has scored."}
          </p>
        </div>

        <div className="mt-6 grid items-start gap-4 lg:grid-cols-2">
          <Panel title="What counts">
            <WhatCounts type={type} />
            {numbers && (
              <table className="data mt-4">
                <thead><tr><th><span className="sr-only">Rating</span></th><th className="num">You</th><th className="num">Them</th></tr></thead>
                <tbody>{([["Attack", mine.attack, theirs.attack], ["Defence", mine.defense, theirs.defense]] as const).map(([label, a, b]) => (
                  <tr key={label}><td className="w-full">{label}</td><td className={`num font-display text-2xl font-bold ${a >= b ? "kind" : ""}`}>{a.toFixed(1)}</td><td className={`num font-display text-2xl font-bold ${b > a ? "kind" : ""}`}>{b.toFixed(1)}</td></tr>
                ))}</tbody>
              </table>
            )}
            {type === "SEASON" && inForm.length > 0 && <p className="mt-3 text-sm text-dim">Club form: {inForm.map((s) => `${s.player.name.split(" ").slice(-1)[0]} ${s.clubForm > 0 ? "+" : "−"}${Math.abs(s.clubForm * 100).toFixed(0)}%`).join(", ")}</p>}
          </Panel>
          <div className="grid gap-4">
            {!fixture.match && (
              <Panel title="Your game plan" action={!fixture.locked && <Link href="/squad" className="link">Change my XI</Link>}>
                <PlanPicker fixture={fixture} />
                <p className="mt-3 text-dim">{fixture.locked ? "Both teams are locked in." : fixture.deadline ? `You can change your mind until ${deadlineText(fixture.deadline)}.` : "You can change your mind until the gameweek starts."}</p>
              </Panel>
            )}
            <Panel title="What's at stake">
              <dl className="flex gap-8">
                {([["Win", ride.win], ["Draw", ride.draw], ["Lose", ride.lose]] as const).map(([label, place]) => (
                  <div key={label} className="flex flex-col-reverse"><dt className="text-sm text-dim">{label}</dt><dd className={`font-display text-3xl font-bold ${place < ride.now ? "text-up" : place > ride.now ? "text-down" : ""}`}>{ordinal(place)}</dd></div>
                ))}
              </dl>
              <p className="mt-2 text-sm text-dim">You&apos;re {ordinal(ride.now)} now. Places assume one goal settles it and nobody else plays.</p>
              <div className="mt-4 border-t border-line pt-4">
                {meetings > 0 && record ? <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-dim">Against them you&apos;ve won {record.won}, drawn {record.drawn} and lost {record.lost}.</p><Form form={record.form} /></div>
                  : <p className="text-dim">{record ? "You've never played each other." : "Looking up your past meetings"}</p>}
              </div>
            </Panel>
          </div>
        </div>
      </Page></div>
    </div>
  );
}
