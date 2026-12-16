"use client";

import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { apiUrl } from "@/lib/api";
import { LeagueFixture, LeagueRow, PriceMovement } from "@/types/league";
import { Match } from "@/types/match";
import { SquadPlayerEntry, Squad, SquadResponse, SquadSummary } from "@/types/squad";

export interface Club {
  squad: Squad;
  players: SquadPlayerEntry[];
  squads: SquadSummary[];
  matches: Match[];
  /** null while the backend has no league endpoints; the pages then say so instead of showing made-up standings */
  league: { table: LeagueRow[]; fixtures: LeagueFixture[] } | null;
  /** net price change per player over the last 7 days, or null when the backend doesn't serve it */
  movements: Map<number, number> | null;
}

type State =
  | { status: "guest" | "loading" | "noSquad" }
  | { status: "error"; message: string }
  | { status: "ready"; club: Club };

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

async function optional<T>(fetcher: Fetcher, path: string): Promise<T | null> {
  try {
    const res = await fetcher(apiUrl(path));
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

async function load(fetcher: Fetcher, probe: (input: string) => Promise<Response>): Promise<State> {
  try {
    const res = await fetcher(apiUrl("/api/squads/me"));
    if (res.status === 404) return { status: "noSquad" };
    if (res.status === 401) return { status: "guest" };
    if (!res.ok) throw new Error(`The server answered with status ${res.status}.`);
    const mine = (await res.json()) as SquadResponse;
    const [squads, matches, table, fixtures, movements] = await Promise.all([
      optional<SquadSummary[]>(fetcher, "/api/squads"),
      optional<Match[]>(fetcher, "/api/matches/me"),
      optional<LeagueRow[]>(probe, "/api/league/table"),
      optional<LeagueFixture[]>(probe, "/api/league/fixtures"),
      optional<PriceMovement[]>(probe, "/api/players/price-movements?days=7"),
    ]);
    return {
      status: "ready",
      club: {
        ...mine,
        squads: squads ?? [],
        matches: matches ?? [],
        league: table && fixtures ? { table, fixtures } : null,
        movements: movements && new Map(movements.map((m) => [m.playerId, Number(m.delta)])),
      },
    };
  } catch (err) {
    const offline = err instanceof TypeError;
    return { status: "error", message: offline ? "The game server isn't answering. Check that the backend is running." : (err as Error).message };
  }
}

const ClubContext = createContext<{ state: State; reload: () => Promise<State> } | undefined>(undefined);

/** Everything about the logged-in manager's club, loaded once and shared by every page. */
export function ClubProvider({ children }: { children: ReactNode }) {
  const { token, ready, authFetch, probe } = useAuth();
  // remembers which token the data belongs to, so a previous user's club is never shown
  const [loaded, setLoaded] = useState<{ token: string; state: State } | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    load(authFetch, probe).then((state) => {
      if (!cancelled) setLoaded({ token, state });
    });
    return () => {
      cancelled = true;
    };
  }, [token, authFetch, probe]);

  const reload = useCallback(async () => {
    const state = await load(authFetch, probe);
    if (token) setLoaded({ token, state });
    return state;
  }, [token, authFetch, probe]);

  const state = useMemo<State>(() => {
    if (!ready) return { status: "loading" };
    if (!token) return { status: "guest" };
    return loaded?.token === token ? loaded.state : { status: "loading" };
  }, [ready, token, loaded]);

  const value = useMemo(() => ({ state, reload }), [state, reload]);
  return <ClubContext.Provider value={value}>{children}</ClubContext.Provider>;
}

export function useClub() {
  const context = useContext(ClubContext);
  if (!context) throw new Error("useClub must be used within ClubProvider");
  return context;
}
