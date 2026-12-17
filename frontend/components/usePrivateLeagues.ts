"use client";

import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useClub } from "@/context/ClubContext";
import { apiUrl, errorText } from "@/lib/api";
import { PrivateLeague } from "@/types/league";

/** Sends a change to a private league and reloads the club. Gives back the league, or null if it was refused. */
export function usePrivateLeagues() {
  const { authFetch } = useAuth();
  const { reload } = useClub();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(path: string, method: "POST" | "PUT" | "DELETE", body?: object): Promise<PrivateLeague | true | null> {
    setBusy(true);
    setError(null);
    try {
      const res = await authFetch(apiUrl(`/api/private-leagues${path}`), { method, ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
      if (!res.ok) throw new Error(await errorText(res, "That didn't work. Try again in a moment."));
      const league = res.status === 204 ? true : ((await res.json()) as PrivateLeague);
      await reload();
      return league;
    } catch (err) {
      setError(err instanceof TypeError ? "The game server isn't answering. Try again in a moment." : (err as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { send, busy, error };
}
