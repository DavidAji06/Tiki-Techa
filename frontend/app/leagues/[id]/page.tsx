"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ReactNode, useState } from "react";
import ClubGate from "@/components/ClubGate";
import Crest from "@/components/Crest";
import FixtureRows from "@/components/FixtureRows";
import { DemoSkip, MatchCard } from "@/components/GameweekPanel";
import Icon from "@/components/Icon";
import LeagueForm from "@/components/LeagueForm";
import LeagueTable from "@/components/LeagueTable";
import { AiTag } from "@/components/MatchType";
import { EmptyState, Page, Panel } from "@/components/ui";
import { usePrivateLeagues } from "@/components/usePrivateLeagues";
import { Club } from "@/context/ClubContext";
import { deadlineText } from "@/lib/matchTypes";
import { PACES, isPlaying, nextMatch, roundName, seasonLength, times } from "@/lib/privateLeagues";
import { PrivateLeague } from "@/types/league";

export default function PrivateLeaguePage() {
  const id = Number(useParams<{ id: string }>().id);
  return (
    <ClubGate title="Private league">
      {(club) => {
        const league = club.privateLeagues.find((l) => l.id === id);
        if (!league) return <Page><Panel><EmptyState title="League not found" action={<Link href="/leagues" className="btn">See my private leagues</Link>}>You aren&apos;t in this league. If someone sent you a code, join with that.</EmptyState></Panel></Page>;
        return isPlaying(league) ? <Season key={league.season!.number} league={league} club={club} /> : <Lobby league={league} club={club} />;
      }}
    </ClubGate>
  );
}

function Header({ league, children, action }: { league: PrivateLeague; children: ReactNode; action?: ReactNode }) {
  return (
    <>
      <Link href="/leagues" className="link">All private leagues</Link>
      <header className="mb-6 mt-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0"><h1 className="break-words !font-extrabold">{league.name}</h1><p className="mt-2 max-w-[62ch] text-dim">{children}</p></div>
        {action}
      </header>
    </>
  );
}

// ---------------------------------------------------------------- before and between seasons

function Lobby({ league: l, club }: { league: PrivateLeague; club: Club }) {
  const { send, busy, error } = usePrivateLeagues();
  const editing = usePrivateLeagues();
  const [edit, setEdit] = useState(false);
  const owner = l.ownerSquadId === club.squad.id;
  const runs = l.members.find((m) => m.squadId === l.ownerSquadId)?.username;
  const next = (l.season?.number ?? 0) + 1;
  const empty = l.fillWithAi ? l.size - l.members.length : 0;
  const alone = !l.fillWithAi && l.members.length < 2;
  const champion = l.season && l.champions[0]?.season === l.season.number ? l.champions[0] : null;
  return (
    <Page>
      <Header league={l} action={owner && <button className="btn" disabled={busy || alone} onClick={() => send(`/${l.id}/start`, "POST")}>{busy ? "Starting" : `Start season ${next}`}</button>}>
        {owner ? alone ? "Share the code. You can start as soon as someone has joined." : `Start season ${next} when everyone is here.` : `Waiting for ${runs} to start season ${next}.`}
      </Header>
      {error && <p role="alert" className="mb-4 text-down">{error}</p>}
      {champion && (
        <section className="panel mb-4 flex flex-wrap items-center gap-x-6 gap-y-4 border-turf p-5 sm:p-7" aria-label="Champion">
          <Crest name={champion.username} size={92} />
          <div className="min-w-0 flex-1 basis-64">
            <p className="flex items-center gap-2 font-semibold text-turf"><Icon name="season" size={18} />Season {champion.season} champion</p>
            <h2 className="truncate pb-1 !text-5xl !font-extrabold">{champion.squadId === club.squad.id ? "You won it" : champion.username}</h2>
            <p className="text-dim">{l.season!.table[0].points} points from {l.season!.table[0].played} matches</p>
          </div>
        </section>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid gap-4">
          <Panel title={`${l.members.length} ${l.members.length === 1 ? "manager has" : "managers have"} joined`} flush>
            <Members league={l} club={club} />
            {empty > 0 && <p className="border-t border-line px-5 py-3 text-dim">AI managers take the other {empty === 1 ? "place" : `${empty} places`} if nobody else joins.</p>}
          </Panel>
          {l.season && <Panel title={`Season ${l.season.number}, final table`} flush><LeagueTable rows={l.season.table} mySquadId={club.squad.id} full name={`table-${l.id}-${l.season.number}`} /></Panel>}
        </div>
        <div className="grid gap-4">
          <Invite league={l} />
          <Panel title="Settings" action={owner && !edit && <button className="link" onClick={() => setEdit(true)}>Change</button>}>
            {edit ? <LeagueForm from={l} members={l.members.length} submit="Save settings" busy={editing.busy} error={editing.error} onCancel={() => setEdit(false)} onSave={async (s) => { if (await editing.send(`/${l.id}`, "PUT", s)) setEdit(false); }} /> : <Settings league={l} managers={l.fillWithAi ? l.size : l.members.length} />}
          </Panel>
          <Honours league={l} />
          <Leave league={l} club={club} />
        </div>
      </div>
    </Page>
  );
}

// ---------------------------------------------------------------- during a season

function Season({ league: l, club }: { league: PrivateLeague; club: Club }) {
  const [all, setAll] = useState(false);
  const season = l.season!;
  const next = nextMatch(l);
  const evening = l.pace === "EVENING";
  const round = next ? season.fixtures.filter((f) => f.gameweek === next.gameweek) : [];
  const at = next ? season.fixtures.indexOf(next) : season.fixtures.length;
  // the matches either side of the next one, until all of them are asked for
  const shown = all ? season.fixtures : season.fixtures.filter((f) => Math.abs(f.gameweek - (next ?? season.fixtures[at - 1])?.gameweek) <= 2);
  return (
    <Page>
      <Header league={l} action={<div className="flex flex-wrap gap-2"><DemoSkip eveningLeague={evening ? l.id : undefined} />{next && !next.locked && <Link href="/squad" className="btn">Set my XI</Link>}</div>}>
        Season {season.number}{next && `, ${roundName(next, l).toLowerCase()}`}. {!season.joined ? "It started before you joined, so you play from the next one."
          : !next ? "You've played all your matches. The champion is crowned after everyone else's."
          : next.locked ? "Both teams are locked in. Changes you make now count from the next match."
          : <>Set your XI, captain and game plan by <strong className="text-ink">{next.deadline ? deadlineText(next.deadline) : "the first kick-off"}</strong>. {evening ? "The match plays itself." : "The matches play themselves."}</>}
      </Header>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 gap-4">
          {round.length > 0 && (
            <section className={`panel grid overflow-hidden ${round.length > 1 ? "md:grid-cols-2" : ""}`} aria-label="Next matches">
              {round.map((f, i) => <MatchCard key={f.id} fixture={f} club={club} table={season.table} className={i ? "border-line max-md:border-t md:border-l" : ""} />)}
            </section>
          )}
          <section className="panel overflow-hidden" aria-label="Table"><LeagueTable rows={season.table} mySquadId={club.squad.id} full name={`table-${l.id}-${season.number}`} /></section>
          {season.joined && (
            <Panel title="Your fixtures" flush action={shown.length < season.fixtures.length || all ? <button className="link" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${season.fixtures.length}`}</button> : undefined}>
              <div className="border-t border-line"><FixtureRows fixtures={shown} mySquadId={club.squad.id} league={l} /></div>
            </Panel>
          )}
        </div>
        <div className="grid gap-4">
          <Invite league={l} />
          <Panel title="Members" flush><Members league={l} club={club} /></Panel>
          <Panel title="Settings"><Settings league={l} managers={season.table.length} /></Panel>
          <Honours league={l} />
          <Leave league={l} club={club} />
        </div>
      </div>
    </Page>
  );
}

// ---------------------------------------------------------------- pieces

function Settings({ league: l, managers }: { league: PrivateLeague; managers: number }) {
  return (
    <ul className="grid gap-1.5">
      <li>{PACES[l.pace].name}</li>
      <li>{l.fillWithAi ? `${l.size} managers, with AI filling empty places` : "Only people who join, up to 20"}</li>
      <li>Everyone plays everyone {times(l.meetings)}</li>
      {managers > 1 && <li className="text-dim">{seasonLength(l, managers)}</li>}
    </ul>
  );
}

function Invite({ league: l }: { league: PrivateLeague }) {
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const copy = async (what: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(what === "code" ? l.code : `${location.origin}/join/${l.code}`);
      setCopied(what);
      setTimeout(() => setCopied(null), 2000);
    } catch { /* the code is on screen to copy by hand */ }
  };
  const full = l.members.length >= l.size;
  return (
    <Panel title="Invite friends">
      <p className="rounded-md bg-raised py-3 text-center font-display text-5xl font-extrabold tracking-[0.15em] select-all">{l.code}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button className="btn btn-quiet btn-small" onClick={() => copy("code")}>{copied === "code" ? "Copied" : "Copy code"}</button>
        <button className="btn btn-small" onClick={() => copy("link")}>{copied === "link" ? "Copied" : "Copy link"}</button>
      </div>
      <p className="mt-3 text-sm text-dim">{full ? "The league is full." : isPlaying(l) ? (l.season!.table.some((r) => r.ai) ? "Anyone who joins now takes over an AI manager, with their points and remaining matches." : "Anyone who joins now plays from the next season.") : "Anyone with the code can join."}</p>
    </Panel>
  );
}

function Members({ league: l, club }: { league: PrivateLeague; club: Club }) {
  const { send, busy, error } = usePrivateLeagues();
  const owner = l.ownerSquadId === club.squad.id;
  return (
    <>
      <ul>
        {l.members.map((m) => (
          <li key={m.squadId} className="flex min-h-14 items-center gap-3 border-t border-line px-5 py-2">
            <Crest name={m.username} size={32} />
            <span className="min-w-0 flex-1"><Link href={`/managers/${m.squadId}`} className="block truncate font-semibold hover:text-turf hover:underline">{m.username}</Link>{m.squadId === l.ownerSquadId && <span className="block text-sm text-dim">Runs the league</span>}</span>
            {owner && m.squadId !== l.ownerSquadId && <Confirm label="Remove" question="Remove them?" busy={busy} onConfirm={() => send(`/${l.id}/members/${m.squadId}`, "DELETE")} />}
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="px-5 py-3 text-down">{error}</p>}
    </>
  );
}

function Honours({ league: l }: { league: PrivateLeague }) {
  if (!l.champions.length) return null;
  return (
    <Panel title="Roll of honour" flush>
      <ol>
        {l.champions.map((c) => (
          <li key={c.season} className="flex min-h-12 items-center gap-3 border-t border-line px-5 py-2">
            <span className="w-20 text-dim">Season {c.season}</span><Crest name={c.username} size={26} /><span className="min-w-0 truncate font-semibold">{c.username}</span>{c.ai && <AiTag />}
          </li>
        ))}
      </ol>
    </Panel>
  );
}

function Leave({ league: l, club }: { league: PrivateLeague; club: Club }) {
  const { send, busy, error } = usePrivateLeagues();
  const router = useRouter();
  const last = l.members.length === 1;
  const leave = async () => { if (await send(`/${l.id}/members/${club.squad.id}`, "DELETE")) router.push("/leagues"); };
  return (
    <div className="px-5">
      <Confirm label={last ? "Close this league" : "Leave this league"} question={last ? "Close it for good?" : "Really leave?"} busy={busy} onConfirm={leave} />
      <p className="mt-2 text-sm text-dim">{last ? "You're the only member, so this closes it for good." : `${isPlaying(l) && l.season!.joined ? "An AI manager plays the rest of your season. " : ""}${l.ownerSquadId === club.squad.id ? "Whoever joined first after you runs it from then on." : "You can come back with the code."}`}</p>
      {error && <p role="alert" className="mt-2 text-down">{error}</p>}
    </div>
  );
}

/** A button that asks once more before doing something that can't be undone. */
function Confirm({ label, question, busy, onConfirm }: { label: string; question: string; busy: boolean; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button className="btn btn-quiet btn-small" onClick={() => setAsking(true)}>{label}</button>;
  return (
    <span className="flex flex-wrap items-center gap-2" role="group" aria-label={question}>
      <button className="btn btn-danger btn-small" autoFocus disabled={busy} onClick={() => { setAsking(false); onConfirm(); }}>{question}</button>
      <button className="btn btn-quiet btn-small" onClick={() => setAsking(false)}>No</button>
    </span>
  );
}
