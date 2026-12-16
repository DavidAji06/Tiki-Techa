"use client";

import Link from "next/link";
import { ReactNode, useState } from "react";
import { EmptyState, Page, Panel, Skeleton } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { Club, useClub } from "@/context/ClubContext";
import { apiUrl } from "@/lib/api";

export function CreateSquad() {
  const { authFetch } = useAuth();
  const { reload } = useClub();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const res = await authFetch(apiUrl("/api/squads"), { method: "POST" });
      // 409: the squad already exists (e.g. a double click), so just load it
      if (!res.ok && res.status !== 409) throw new Error();
      await reload();
    } catch {
      setError("Your squad couldn't be created. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button className="btn" onClick={create} disabled={busy}>{busy ? "Creating squad" : "Create my squad"}</button>
      {error && <p role="alert" className="mt-3 text-down">{error}</p>}
    </div>
  );
}

/** Renders a page once the club is loaded, and the right loading, error or sign-in state until then. */
export default function ClubGate({ title, children }: { title: string; children: (club: Club) => ReactNode }) {
  const { state, reload } = useClub();
  const [retrying, setRetrying] = useState(false);
  if (state.status === "ready") return children(state.club);
  if (state.status === "loading") return <Skeleton />;
  return (
    <Page>
      <h1 className="mb-6">{title}</h1>
      <Panel>
        {state.status === "guest" && (
          <EmptyState title="Log in to see your club" action={<div className="flex gap-3"><Link href="/login" className="btn">Log in</Link><Link href="/register" className="btn btn-quiet">Create account</Link></div>}>
            This page belongs to a manager. Log in, or create an account to start one.
          </EmptyState>
        )}
        {state.status === "noSquad" && (
          <EmptyState title="You don't have a squad yet" action={<CreateSquad />}>You get £100m to spend on 15 players.</EmptyState>
        )}
        {state.status === "error" && (
          <EmptyState title="Your club couldn't be loaded" action={
            <button className="btn" disabled={retrying} onClick={async () => { setRetrying(true); await reload(); setRetrying(false); }}>{retrying ? "Trying again" : "Try again"}</button>
          }>{state.message}</EmptyState>
        )}
      </Panel>
    </Page>
  );
}
