"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Versus from "@/components/Versus";
import { useReveal } from "@/components/fx/Reveal";
import { useAuth } from "@/context/AuthContext";
import { Club, useClub } from "@/context/ClubContext";
import { apiUrl, errorText } from "@/lib/api";
import { saveBefore } from "@/lib/match";
import { clickPoint } from "@/lib/theme";
import { Match } from "@/types/match";

export interface Opponent { squadId: number; username: string; ai?: boolean }

/** Starts a match from a button press: the versus screen opens on the click, kicking off plays the match behind it, then the match centre appears. */
export function usePlay(club: Club) {
  const { authFetch, username } = useAuth();
  const { reload } = useClub();
  const reveal = useReveal();
  const router = useRouter();
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function play(e: React.MouseEvent<HTMLElement>, opponent: Opponent, options: { league?: boolean; home?: boolean } = {}) {
    if (playing) return;
    const home = !opponent.ai && options.home !== false;
    const league = Boolean(options.league);
    let decide: (kickOff: boolean) => void = () => {};
    const decision = new Promise<boolean>((resolve) => { decide = resolve; });
    setPlaying(true);
    setError(null);
    try {
      await reveal(clickPoint(e), <Versus club={club} me={username ?? "You"} opponent={opponent} league={league} home={home} onDecide={decide} />, async () => {
        if (!(await decision)) return;
        const res = await authFetch(apiUrl("/api/matches"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ opponentSquadId: opponent.squadId, league, home }),
        });
        if (!res.ok) throw new Error(await errorText(res, "The match couldn't be played. Try again."));
        const match = (await res.json()) as Match;
        saveBefore(match.id, {
          prices: Object.fromEntries(club.players.filter((p) => p.starting).map((p) => [p.player.id, Number(p.player.nowCost)])),
          table: league && club.league ? club.league.table.map((r) => r.squadId) : null,
        });
        await reload();
        router.push(`/matches/${match.id}`);
      });
    } catch (err) {
      setError(err instanceof TypeError ? "The game server isn't answering. Check your connection and try again." : (err as Error).message);
    } finally {
      setPlaying(false);
    }
  }
  return { play, playing, error };
}
