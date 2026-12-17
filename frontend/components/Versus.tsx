"use client";

import { useEffect, useState } from "react";
import Crest, { crestColours } from "@/components/Crest";
import Icon from "@/components/Icon";
import { surname } from "@/components/Pitch";
import Shirt from "@/components/Shirt";
import { Kind } from "@/components/MatchType";
import { Form } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { Club } from "@/context/ClubContext";
import { AI_LEVELS } from "@/lib/ai";
import { apiUrl } from "@/lib/api";
import { formation, ordinal } from "@/lib/positions";
import { LeagueRow } from "@/types/league";
import { HeadToHead } from "@/types/match";
import { Player } from "@/types/player";
import { SquadDetail } from "@/types/squad";

interface Starter { player: Player; captain: boolean }

/** The screen before a friendly: who is playing and how they line up. Nothing is played until Kick off. */
export default function Versus({ club, me, opponent, onDecide }: {
  club: Club; me: string; opponent: { squadId: number; username: string; ai?: boolean }; onDecide: (kickOff: boolean) => void;
}) {
  const home = !opponent.ai; // the AI always hosts
  const { authFetch } = useAuth();
  const [their, setTheir] = useState<SquadDetail | null>(null);
  const [record, setRecord] = useState<HeadToHead | null>(null);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // extras: if either can't be loaded the match can still be played
    const get = (path: string) => authFetch(apiUrl(path)).then((res) => (res.ok ? res.json() : null)).catch(() => null);
    get(`/api/squads/${opponent.squadId}`).then((d) => { if (!cancelled) setTheir(d); });
    get(`/api/matches/head-to-head/${opponent.squadId}`).then((r) => { if (!cancelled) setRecord(r); });
    return () => { cancelled = true; };
  }, [authFetch, opponent.squadId]);

  useEffect(() => {
    const back = () => onDecide(false);
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") back(); };
    window.addEventListener("popstate", back);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("popstate", back); window.removeEventListener("keydown", key); };
  }, [onDecide]);

  const mySide = { name: me, xi: club.players.filter((p) => p.starting), note: "You" };
  const theirSide = { name: opponent.username, xi: their?.players.filter((p) => p.starting) ?? [], note: their?.summary.difficulty ? `${AI_LEVELS[their.summary.difficulty].label} AI manager` : standing(club.league?.table, opponent.squadId) };
  const [left, right] = home ? [mySide, theirSide] : [theirSide, mySide];
  const meetings = record ? record.won + record.drawn + record.lost : 0;

  return (
    <div className="relative flex min-h-full w-full flex-col justify-center overflow-clip px-4 pt-6 sm:px-8 sm:pb-6">
      <Backdrop left={left.name} right={right.name} />
      <div className="relative mx-auto w-full max-w-5xl">
        <div className="text-center"><Kind match={{ type: null, league: false }} /></div>
        <FaceOff left={left} right={right} />
        <Formations left={left.xi} right={right.xi} />

        <div className="mt-4 grid gap-x-10 gap-y-4 text-center sm:grid-cols-2">
          <div>
            <h3 className="text-xl">What&apos;s at stake</h3>
            <p className="mt-2 text-dim">Nothing but pride: friendlies don&apos;t earn points or move prices.</p>
          </div>
          <div>
            <h3 className="text-xl">Head to head</h3>
            {meetings > 0 && record ? (
              <>
                <p className="mt-2 text-dim">Won {record.won}, drawn {record.drawn}, lost {record.lost}. Goals {record.goalsFor}&ndash;{record.goalsAgainst}.</p>
                <div className="mt-2 flex justify-center"><Form form={record.form} /></div>
              </>
            ) : <p className="mt-2 text-dim">{record ? "You've never played each other." : "Looking up your past meetings"}</p>}
          </div>
        </div>

        <div className="mt-6 flex justify-center gap-3 max-sm:sticky max-sm:bottom-0 max-sm:-mx-4 max-sm:border-t max-sm:border-line max-sm:bg-ground max-sm:p-3">
          <button autoFocus className="btn !min-h-14 min-w-52 text-lg max-sm:min-w-0 max-sm:flex-1" disabled={started} onClick={() => { setStarted(true); onDecide(true); }}><Icon name="play" size={16} />{started ? "Kicking off" : "Kick off"}</button>
          {!started && <button className="btn btn-quiet !min-h-14" onClick={() => onDecide(false)}>Not yet</button>}
        </div>
      </div>
    </div>
  );
}

export function standing(table: LeagueRow[] | undefined, squadId: number) {
  const place = (table?.findIndex((r) => r.squadId === squadId) ?? -1) + 1;
  return place ? `${ordinal(place)} in the league` : "manager";
}

/** The two clubs' colours, meeting in the middle. */
export function Backdrop({ left, right }: { left: string; right: string }) {
  return (
    <>
      <div className="versus-left absolute inset-0" style={{ "--club": crestColours(left)[0] } as React.CSSProperties} aria-hidden="true" />
      <div className="versus-right absolute inset-0" style={{ "--club": crestColours(right)[0] } as React.CSSProperties} aria-hidden="true" />
    </>
  );
}

export function FaceOff({ left, right }: { left: { name: string; note: string }; right: { name: string; note: string } }) {
  return (
    <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 sm:gap-8">
      {[left, right].map((side, i) => (
        <div key={i} className={`flex min-w-0 flex-col items-center gap-2 text-center ${i ? "enter-right col-start-3" : "enter-left"} row-start-1`}>
          <Crest name={side.name} size={112} />
          <h2 className="max-w-full truncate pb-1 !text-3xl !font-extrabold sm:!text-5xl">{side.name}</h2>
          <p className="text-sm text-dim">{i ? "Away" : "Home"}, {side.note === "You" ? "you" : side.note}</p>
        </div>
      ))}
      <span className="versus-v col-start-2 row-start-1 font-display text-6xl font-extrabold text-turf sm:text-8xl">v</span>
    </div>
  );
}

/** Both XIs on one pitch, facing each other. Each line of players walks on in turn. A number, if there is one, is what counts for him in this match. */
export function Formations({ left, right }: { left: (Starter & { number?: string })[]; right: (Starter & { number?: string })[] }) {
  const half = (xi: typeof left, mirrored: boolean) => (
    <div className="flex min-w-0 flex-1 justify-around">
      {(mirrored ? [4, 3, 2, 1] : [1, 2, 3, 4]).map((position) => (
        <div key={position} className="flex min-w-0 flex-1 flex-col items-center justify-around">
          {xi.filter((s) => s.player.positionId === position).map(({ player, captain, number }) => (
            <span key={player.id} className="walk-on flex max-w-full flex-col items-center" style={{ animationDelay: `${300 + position * 110}ms` }}>
              <span className="relative"><Shirt club={player.team.shortName} size={30} />{captain && <Armband />}
                {number !== undefined && <span className="kind-number absolute -bottom-1 left-1/2 -translate-x-1/2 rounded px-1 text-xs font-extrabold leading-4">{number}</span>}</span>
              <span className="max-w-full truncate text-xs font-semibold max-sm:hidden">{surname(player.name)}</span>
            </span>
          ))}
        </div>
      ))}
    </div>
  );
  const shape = (xi: Starter[]) => (xi.length ? formation(xi.map((s) => s.player.positionId)) : "");
  return (
    <div className="mt-4">
      <div className="relative h-72 overflow-hidden rounded-[10px] bg-grass sm:h-80">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full text-chalk" fill="none" stroke="currentColor" aria-hidden="true">
          <path vectorEffect="non-scaling-stroke" strokeWidth="1.5" d="M2 4h96v92H2zM50 4v92M2 26h13v48H2M98 26H85v48h13" />
          <ellipse vectorEffect="non-scaling-stroke" strokeWidth="1.5" cx="50" cy="50" rx="8" ry="20" />
        </svg>
        <div className="relative flex h-full py-3">{half(left, false)}{half(right, true)}</div>
      </div>
      <div className="mt-1 flex justify-between font-display text-2xl font-bold"><span>{shape(left)}</span><span>{shape(right)}</span></div>
    </div>
  );
}

export function Armband() {
  return <span className="absolute -right-1.5 -top-1 grid size-4 place-items-center rounded-sm bg-ink text-[0.6875rem] font-extrabold leading-none text-ground" title="Captain">C</span>;
}
