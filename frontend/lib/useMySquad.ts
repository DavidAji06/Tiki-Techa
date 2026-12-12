"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { apiUrl } from "@/lib/api";
import { SquadResponse } from "@/types/squad";

export interface SquadLoadResult {
  data: SquadResponse | null;
  /** logged in, but no squad created yet */
  notFound: boolean;
  error: string | null;
}

type AuthFetch = (input: string, init?: RequestInit) => Promise<Response>;

async function loadSquad(authFetch: AuthFetch): Promise<SquadLoadResult> {
  try {
    const response = await authFetch(apiUrl("/api/squads/me"));
    if (response.status === 401) return { data: null, notFound: false, error: "Your session has expired" };
    if (response.status === 404) return { data: null, notFound: true, error: null };
    if (!response.ok) return { data: null, notFound: false, error: "Failed to load squad" };
    return { data: (await response.json()) as SquadResponse, notFound: false, error: null };
  } catch (err) {
    return { data: null, notFound: false, error: err instanceof Error ? err.message : "Could not reach the server" };
  }
}

/**
 * The logged-in user's squad. `result` is null while loading or when logged out; call `reload`
 * after anything that changes the squad (buying, selling, saving a lineup).
 */
export function useMySquad() {
  const { token, authFetch } = useAuth();
  // remember which token a result belongs to, so a previous user's squad is never shown
  const [loaded, setLoaded] = useState<{ token: string; result: SquadLoadResult } | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    loadSquad(authFetch).then((result) => {
      if (!cancelled) setLoaded({ token, result });
    });
    return () => {
      cancelled = true;
    };
  }, [token, authFetch]);

  const reload = useCallback(async () => {
    if (!token) return;
    const result = await loadSquad(authFetch);
    setLoaded({ token, result });
  }, [token, authFetch]);

  const result = token && loaded?.token === token ? loaded.result : null;
  return { result, loading: Boolean(token) && result === null, reload };
}
