"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Page } from "@/components/ui";
import { usePrivateLeagues } from "@/components/usePrivateLeagues";
import { useAuth } from "@/context/AuthContext";
import { useClub } from "@/context/ClubContext";
import { startingXIProblem } from "@/lib/positions";
import { clearInvite, saveInvite } from "@/lib/privateLeagues";

/** Where an invite link leads. The code is kept until it's used, so signing up and picking a squad can come first. */
export default function JoinPage() {
  const code = useParams<{ code: string }>().code.toUpperCase();
  const router = useRouter();
  const { token, ready } = useAuth();
  const { state } = useClub();
  const { send, busy, error } = usePrivateLeagues();
  useEffect(() => saveInvite(code), [code]);

  const hasXI = state.status === "ready" && startingXIProblem(state.club.players.filter((p) => p.starting).map((p) => p.player.positionId)) === null;
  async function join() {
    const league = await send("/join", "POST", { code });
    if (league && league !== true) { clearInvite(); router.push(`/leagues/${league.id}`); }
  }
  return (
    <Page>
      <div className="mx-auto max-w-xl py-6 text-center sm:py-12">
        <h1 className="!font-extrabold">You&apos;re invited</h1>
        <p className="mt-3 text-lg text-dim">Someone wants to play you in their private league. The code is</p>
        <p className="my-6 font-display text-7xl font-extrabold tracking-[0.15em] text-turf">{code}</p>
        {!ready || (token && state.status === "loading") ? <div className="bone mx-auto h-11 w-40" /> : !token ? (
          <>
            <p className="mb-4 text-dim">Create an account and pick a squad first. We&apos;ll keep the invite for you.</p>
            <div className="flex flex-wrap justify-center gap-3"><Link href="/register" className="btn">Create account</Link><Link href="/login" className="btn btn-quiet">Log in</Link></div>
          </>
        ) : hasXI ? (
          <button className="btn" disabled={busy} onClick={join}>{busy ? "Joining" : "Join the league"}</button>
        ) : (
          <><p className="mb-4 text-dim">You need a full starting XI before you can join. We&apos;ll keep the invite for you.</p><Link href="/" className="btn">Finish building my club</Link></>
        )}
        {error && <p role="alert" className="mt-4 text-down">{error}</p>}
      </div>
    </Page>
  );
}
