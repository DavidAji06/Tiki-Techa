"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import ClubGate from "@/components/ClubGate";
import LeagueForm from "@/components/LeagueForm";
import LeagueTabs from "@/components/LeagueTabs";
import { LeagueLine } from "@/components/PrivateLeaguesPanel";
import { Page, PageHeader, Panel } from "@/components/ui";
import { usePrivateLeagues } from "@/components/usePrivateLeagues";
import { useAccount } from "@/context/AccountContext";
import { useAuth } from "@/context/AuthContext";
import { Club } from "@/context/ClubContext";
import { clearInvite } from "@/lib/privateLeagues";

export default function PrivateLeaguesPage() {
  return <ClubGate title="Private leagues">{(club) => <PrivateLeagues club={club} />}</ClubGate>;
}

function PrivateLeagues({ club }: { club: Club }) {
  const router = useRouter();
  const { demo } = useAuth();
  const { colours } = useAccount();
  const joining = usePrivateLeagues();
  const creating = usePrivateLeagues();
  const [code, setCode] = useState("");
  const open = (league: Awaited<ReturnType<typeof joining.send>>) => {
    if (league && league !== true) { clearInvite(); router.push(`/leagues/${league.id}`); }
  };
  return (
    <Page>
      <LeagueTabs current="private" colours={colours} />
      <PageHeader title="Private leagues">Play your friends with the same squad. Share a code, pick how often you play, and crown a champion at the end of every season.</PageHeader>
      {club.privateLeagues.length > 0 && (
        <section className="panel mb-4 overflow-hidden" aria-label="Your private leagues">
          <ul>{club.privateLeagues.map((l) => <li key={l.id} className="border-t border-line first:border-t-0"><LeagueLine league={l} mySquadId={club.squad.id} /></li>)}</ul>
        </section>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <Panel title="Join with a code">
          <form className="grid gap-3" onSubmit={async (e) => { e.preventDefault(); open(await joining.send("/join", "POST", { code })); }}>
            <label htmlFor="league-code" className="text-dim">Six letters and numbers, from whoever runs the league.{demo && " In the demo, try TECHA7."}</label>
            <input id="league-code" className="field !min-h-14 text-center font-display !text-4xl font-bold uppercase tracking-[0.2em]" value={code} onChange={(e) => setCode(e.target.value)} maxLength={10} autoComplete="off" autoCapitalize="characters" spellCheck={false} required />
            {joining.error && <p role="alert" className="text-down">{joining.error}</p>}
            <button className="btn justify-self-start" disabled={joining.busy}>{joining.busy ? "Joining" : "Join league"}</button>
          </form>
        </Panel>
        <Panel title="Start your own">
          <LeagueForm submit={creating.busy ? "Creating" : "Create league"} busy={creating.busy} error={creating.error} onSave={async (s) => open(await creating.send("", "POST", s))} />
        </Panel>
      </div>
    </Page>
  );
}
