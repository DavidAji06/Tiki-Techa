"use client";

import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { apiUrl } from "@/lib/api";
import { League, NextGameweek, PriceMovement, PrivateLeague } from "@/types/league";
import { Match } from "@/types/match";
import { PlayerGameweek } from "@/types/player";
import { Seasons } from "@/types/season";
import { SquadPlayerEntry, Squad, SquadResponse, SquadSummary } from "@/types/squad";

export interface Club {
  squad: Squad;
  players: SquadPlayerEntry[];
  squads: SquadSummary[];
  matches: Match[];
  /** null between seasons, or if it couldn't be loaded; everything else still works */
  league: League | null;
  /** the leagues I joined with a code, oldest first */
  privateLeagues: PrivateLeague[];
  /** the sides against each other, champions and every title; null if it couldn't be loaded */
  seasons: Seasons | null;
  /** net price change per player over the last 7 days, or null if it couldn't be loaded */
  movements: Map<number, number> | null;
  /** each of my players' last few real gameweeks, oldest first; empty if they couldn't be loaded */
  gameweeks: Map<number, PlayerGameweek[]>;
  nextGameweek: NextGameweek | null;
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

async function load(fetcher: Fetcher): Promise<State> {
  try {
    const res = await fetcher(apiUrl("/api/squads/me"));
    if (res.status === 404) return { status: "noSquad" };
    if (res.status === 401) return { status: "guest" };
    if (!res.ok) throw new Error(`The server answered with status ${res.status}.`);
    const mine = (await res.json()) as SquadResponse;
    const ids = mine.players.map((p) => p.player.id);
    const [squads, matches, league, privateLeagues, seasons, movements, gameweeks, nextGameweek] = await Promise.all([
      optional<SquadSummary[]>(fetcher, "/api/squads"),
      optional<Match[]>(fetcher, "/api/matches/me"),
      optional<League>(fetcher, "/api/league"),
      optional<PrivateLeague[]>(fetcher, "/api/private-leagues"),
      optional<Seasons>(fetcher, "/api/seasons"),
      optional<PriceMovement[]>(fetcher, "/api/players/price-movements?days=7"),
      ids.length ? optional<PlayerGameweek[]>(fetcher, `/api/players/gameweeks?ids=${ids}`) : null,
      optional<NextGameweek>(fetcher, "/api/fixtures/next-gameweek"),
    ]);
    return {
      status: "ready",
      club: {
        ...mine,
        squads: squads ?? [],
        matches: matches ?? [],
        league,
        privateLeagues: privateLeagues ?? [],
        seasons,
        movements: movements && new Map(movements.map((m) => [m.playerId, Number(m.delta)])),
        gameweeks: new Map(ids.map((id) => [id, gameweeks?.filter((w) => w.playerId === id) ?? []])),
        nextGameweek,
      },
    };
  } catch (err) {
    const offline = err instanceof TypeError;
    return { status: "error", message: offline ? "The game server isn't answering. Check that the backend is running." : (err as Error).message };
  }
}

const ClubContext = createContext<{ state: State; reload: () => Promise<State> } | undefined>(undefined);

const REFRESH_MS = 60_000;

/** Everything about the logged-in manager's club, loaded once and shared by every page. */
export function ClubProvider({ children }: { children: ReactNode }) {
  const { token, demo, ready, authFetch } = useAuth();
  // remembers which token the data belongs to, so a previous user's club is never shown
  const [loaded, setLoaded] = useState<{ token: string; state: State } | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    load(authFetch).then((state) => {
      if (!cancelled) setLoaded({ token, state });
    });
    return () => {
      cancelled = true;
    };
  }, [token, authFetch]);

  const reloads = useRef(0);
  const reload = useCallback(async () => {
    reloads.current++;
    const state = await load(authFetch);
    if (token) setLoaded({ token, state });
    return state;
  }, [token, authFetch]);

  // other managers' results and price changes turn up by themselves while the page is being looked at
  useEffect(() => {
    if (!token || demo) return;
    let cancelled = false;
    const refresh = async () => {
      if (document.hidden) return;
      const before = reloads.current;
      const state = await load(authFetch);
      // keep what is on screen if this failed, or if something was bought, sold or played meanwhile
      if (!cancelled && before === reloads.current && state.status === "ready") setLoaded({ token, state });
    };
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => { cancelled = true; clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [token, demo, authFetch]);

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
