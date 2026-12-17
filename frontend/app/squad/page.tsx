"use client";

import Link from "next/link";
import { useState } from "react";
import ClubGate from "@/components/ClubGate";
import FormChart from "@/components/FormChart";
import { Pitch, PlayerToken } from "@/components/Pitch";
import PriceTick from "@/components/PriceTick";
import Shirt from "@/components/Shirt";
import Icon from "@/components/Icon";
import { useMomentum } from "@/components/fx/useMomentum";
import { Change, EmptyState, Figures, Page, PageHeader, Panel } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { Club, useClub } from "@/context/ClubContext";
import { apiUrl, errorText, formatPrice } from "@/lib/api";
import { isInForm } from "@/lib/form";
import { SQUAD_SIZE, bestXI, formation, getPositionLabel, startingXIProblem, withinXILimits } from "@/lib/positions";
import { useSeen } from "@/lib/seen";

export default function SquadPage() {
  return <ClubGate title="Squad">{(club) => <SquadBoard club={club} />}</ClubGate>;
}

function SquadBoard({ club }: { club: Club }) {
  const { authFetch } = useAuth();
  const { reload } = useClub();
  const [edited, setEdited] = useState<number[] | null>(null); // null = showing the saved XI
  const [pickedCaptain, setPickedCaptain] = useState<number | null>(null); // null = the saved one
  const [selected, setSelected] = useState<number | null>(null);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [selling, setSelling] = useState(false);

  const all = club.players.map((p) => p.player);
  const xi = edited ?? club.players.filter((p) => p.starting).map((p) => p.player.id);
  const wanted = pickedCaptain ?? club.players.find((p) => p.captain)?.player.id ?? null;
  const captain = wanted !== null && xi.includes(wanted) ? wanted : null; // he loses it on the bench
  const changed = edited !== null || pickedCaptain !== null;
  const { before: lastPrices } = useSeen("squad-prices", Object.fromEntries(all.map((p) => [p.id, Number(p.nowCost)])));
  const starters = all.filter((p) => xi.includes(p.id));
  const bench = all.filter((p) => !xi.includes(p.id)).sort((a, b) => a.positionId - b.positionId);
  const problem = startingXIProblem(starters.map((p) => p.positionId));
  const positions = (ids: number[]) => ids.map((id) => all.find((p) => p.id === id)!.positionId);

  /** The XI after swapping two players, or null if that isn't a swap or breaks the formation rules. */
  const swapped = (a: number, b: number): number[] | null => {
    if (xi.includes(a) === xi.includes(b)) return null;
    const [out, on] = xi.includes(a) ? [a, b] : [b, a];
    const next = xi.map((id) => (id === out ? on : id));
    return (next.length === 11 ? startingXIProblem(positions(next)) === null : withinXILimits(positions(next))) ? next : null;
  };
  const change = (next: number[]) => { setEdited(next); setSelected(null); setSelling(false); setMessage(null); };
  const trySwap = (a: number, b: number) => {
    const next = swapped(a, b);
    if (next) change(next);
    else setMessage({ text: xi.includes(a) === xi.includes(b) ? "Swap a starter with someone on the bench." : "That swap would break the formation rules.", bad: true });
  };
  const momentum = useMomentum<number>(trySwap);

  const pick = (id: number) => {
    setSelling(false);
    if (selected === null) { setMessage(null); return setSelected(id); }
    if (selected === id) return setSelected(null);
    if (swapped(selected, id)) return change(swapped(selected, id)!);
    setMessage(null);
    setSelected(id);
  };

  async function send(path: string, method: string, body: object, done: string) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await authFetch(apiUrl(path), { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) return setMessage({ text: await errorText(res, "That didn't work. Try again."), bad: true });
      setSelected(null);
      setSelling(false);
      if (!path.endsWith("sell")) setPickedCaptain(null);
      // a sale keeps unsaved lineup edits, minus the player who left
      setEdited((e) => (path.endsWith("sell") ? e?.filter((id) => id !== (body as { playerId: number }).playerId) ?? null : null));
      await reload();
      setMessage({ text: done });
    } catch {
      setMessage({ text: "The game server isn't answering. Try again in a moment.", bad: true });
    } finally {
      setBusy(false);
    }
  }

  const entry = club.players.find((p) => p.player.id === selected);
  const value = all.reduce((n, p) => n + Number(p.nowCost), 0);
  const token = (p: (typeof all)[number]) => (
    <PlayerToken player={p} momentum={momentum} size={44} note={<PriceTick id={p.id} value={p.nowCost} from={lastPrices?.[p.id]} />} selected={selected === p.id}
      card={{ captain: p.id === captain, inForm: isInForm(club.gameweeks.get(p.id)) }}
      dimmed={selected !== null && selected !== p.id && !swapped(selected, p.id)} onPick={() => pick(p.id)} />
  );

  if (!all.length) return <Page><h1 className="mb-6">Squad</h1><Panel><EmptyState title="Your squad is empty" action={<Link href="/players" className="btn">Open the market</Link>}>You have {formatPrice(club.squad.budgetRemaining)} to spend on 15 players.</EmptyState></Panel></Page>;

  return (
    <Page>
      <PageHeader title="Squad" aside={<Figures items={[{ label: "Players", value: `${all.length} of ${SQUAD_SIZE}` }, { label: "Squad value", value: formatPrice(value) }, { label: "To spend", value: formatPrice(club.squad.budgetRemaining) }]} />}>
        Pick a player, then pick who to swap him with. With a mouse you can also drag one onto the other.
      </PageHeader>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0">
          <div className="panel mb-4 flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3">
            <span className="font-display text-4xl font-extrabold">{formation(starters.map((p) => p.positionId))}</span>
            <p className={`flex-1 basis-40 ${problem ? "text-level" : "text-dim"}`}>{problem ?? (changed ? "Changes not saved yet" : captain === null ? "Pick a starter to make him captain: he counts a little extra in matches" : "This is your saved lineup")}</p>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-quiet btn-small" disabled={busy} onClick={() => { const best = bestXI(all); change(best.map((p) => p.id)); setPickedCaptain([...best].sort((a, b) => b.totalPoints - a.totalPoints)[0].id); }}>Auto-pick</button>
              {changed && <button className="btn btn-quiet btn-small" disabled={busy} onClick={() => { setEdited(null); setPickedCaptain(null); setSelected(null); }}>Undo</button>}
              <button className="btn btn-small" disabled={!changed || problem !== null || busy} onClick={() => send("/api/squads/lineup", "PATCH", { startingPlayerIds: xi, captainId: captain }, "Lineup saved")}>Save lineup</button>
            </div>
          </div>
          <Pitch players={starters} className="h-[42rem]" token={token} />
          <p className="mt-2 text-sm text-dim">Borders show positions. <strong className="text-ink">C</strong> is your captain. <Icon name="flame" size={13} className="inline text-turf" /> means in form: five or more points a week lately.</p>
        </div>

        {entry && !message && (
          <div className="panel fixed inset-x-4 bottom-20 z-30 flex items-center gap-3 px-4 py-2 lg:hidden">
            <Shirt club={entry.player.team.shortName} size={32} />
            <span className="min-w-0 flex-1 truncate font-semibold">{entry.player.name}</span>
            <button className="btn btn-small" onClick={() => document.getElementById("player")?.scrollIntoView({ block: "start" })}>Details</button>
          </div>
        )}
        <aside className="grid gap-4 lg:sticky lg:top-4">
          <section className="panel px-3 py-4" aria-label="Bench">
            <h2 className="px-2">Bench</h2>
            {bench.length ? <div className="mt-2 grid grid-cols-4 gap-1 lg:grid-cols-2">{bench.map((p) => <div key={p.id} className="flex min-w-0 justify-center">{token(p)}</div>)}</div> : <p className="px-2 pt-2 text-dim">Nobody on the bench.</p>}
          </section>
          <p role="status" className={message ? `panel px-5 py-3 font-semibold max-lg:fixed max-lg:inset-x-4 max-lg:bottom-20 max-lg:z-30 ${message.bad ? "text-down" : "text-up"}` : "sr-only"}>{message?.text}</p>
          <div id="player" className="scroll-mt-4"><Panel>
            {entry ? (
              <div key={entry.player.id} className="feed-in">
                <div className="flex items-center gap-4"><Shirt club={entry.player.team.shortName} size={64} /><div className="min-w-0"><h2 className="!text-3xl">{entry.player.name}</h2><p className="mt-1 text-dim">{getPositionLabel(entry.player.positionId)}, {entry.player.team.name}</p></div></div>
                <dl className="mt-5">
                  {([["Price now", formatPrice(entry.player.nowCost)], ["You paid", formatPrice(entry.purchasePrice)], ["Since signing", <Change key="c" value={Math.round((Number(entry.player.nowCost) - Number(entry.purchasePrice)) * 10) / 10} />], ["Season points", entry.player.totalPoints], ["Picked by", `${entry.player.selectedByPercent}% of FPL`],
                    ...(entry.player.positionId >= 3 ? [["Goals", entry.player.goalsScored], ["Assists", entry.player.assists]] : [["Clean sheets", entry.player.cleanSheets], ["Goals conceded", entry.player.goalsConceded]])] as [string, React.ReactNode][]).map(([k, v]) => (
                    <div key={k} className="flex justify-between border-t border-line py-2"><dt className="text-dim">{k}</dt><dd className="font-semibold">{v}</dd></div>
                  ))}
                </dl>
                {club.gameweeks.get(entry.player.id)?.length ? <div className="border-t border-line pt-4"><FormChart weeks={club.gameweeks.get(entry.player.id)!} /></div> : null}
                <div className="mt-4 grid gap-2">
                  {xi.includes(entry.player.id) && (entry.player.id === captain
                    ? <p className="text-center font-semibold">He&apos;s your captain</p>
                    : <button className="btn" disabled={busy} onClick={() => { setPickedCaptain(entry.player.id); setMessage(null); }}>Make captain</button>)}
                  {xi.includes(entry.player.id)
                    ? <button className="btn btn-quiet" onClick={() => change(xi.filter((id) => id !== entry.player.id))}>Move to bench</button>
                    : xi.length < 11 && withinXILimits(positions([...xi, entry.player.id])) && <button className="btn" onClick={() => change([...xi, entry.player.id])}>Start him</button>}
                  {selling ? (
                    <div className="rounded-md bg-raised p-3">
                      <p>Sell {entry.player.name} for {formatPrice(entry.player.nowCost)}?</p>
                      <div className="mt-3 flex gap-2"><button className="btn btn-danger btn-small" disabled={busy} onClick={() => send("/api/transfers/sell", "POST", { playerId: entry.player.id }, `${entry.player.name} sold`)}>Sell player</button><button className="btn btn-quiet btn-small" onClick={() => setSelling(false)}>Keep</button></div>
                    </div>
                  ) : <button className="btn btn-danger" onClick={() => setSelling(true)}>Sell player</button>}
                </div>
              </div>
            ) : (
              <><h2>Pick a player</h2><p className="mt-2 text-dim">You&apos;ll see his price, his numbers and who he can swap with.</p>{all.length < SQUAD_SIZE && <Link href="/players" className="btn mt-4">Sign {SQUAD_SIZE - all.length} more</Link>}</>
            )}
          </Panel></div>
        </aside>
      </div>
    </Page>
  );
}
