"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Crest from "@/components/Crest";
import { useReveal } from "@/components/fx/Reveal";
import { useAuth } from "@/context/AuthContext";
import { Club, useClub } from "@/context/ClubContext";
import { apiUrl } from "@/lib/api";
import { saveBefore } from "@/lib/match";
import { clickPoint } from "@/lib/theme";
import { Match } from "@/types/match";

export interface Opponent { squadId: number; username: string; ai?: boolean }

/** Starts a match from a button press: the reveal opens on the click, the match is played behind it, then the match centre appears. */
export function usePlay(club: Club) {
  const { authFetch } = useAuth();
  const { reload } = useClub();
  const reveal = useReveal();
  const router = useRouter();
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function play(e: React.MouseEvent<HTMLElement>, opponent: Opponent, options: { league?: boolean; home?: boolean } = {}) {
    if (playing) return;
    const at = clickPoint(e);
    const me = club.squad.user?.username ?? club.squads.find((s) => s.id === club.squad.id)?.username ?? "You";
    const home = !opponent.ai && options.home !== false;
    const sides = home ? [me, opponent.username] : [opponent.username, me];
    setPlaying(true);
    setError(null);
    try {
      await reveal(at, (
        <div className="grid w-full max-w-4xl grid-cols-[1fr_auto_1fr] items-center gap-4 px-4 text-center font-display font-extrabold sm:gap-10">
          <div className="flex min-w-0 flex-col items-center gap-4"><Crest name={sides[0]} size={120} /><span className="max-w-full truncate text-3xl sm:text-5xl">{sides[0]}</span></div>
          <span className="text-4xl sm:text-6xl">v</span>
          <div className="flex min-w-0 flex-col items-center gap-4"><Crest name={sides[1]} size={120} /><span className="max-w-full truncate text-3xl sm:text-5xl">{sides[1]}</span></div>
        </div>
      ), async () => {
        const body = opponent.ai ? undefined : JSON.stringify({ opponentSquadId: opponent.squadId, ...(options.league ? { league: true, home } : {}) });
        const res = await authFetch(apiUrl(opponent.ai ? "/api/matches/vs-ai" : "/api/matches"), {
          method: "POST", body, headers: body ? { "Content-Type": "application/json" } : undefined,
        });
        if (!res.ok) throw new Error((await res.text()) || "The match couldn't be played. Try again.");
        const match = (await res.json()) as Match;
        saveBefore(match.id, {
          prices: Object.fromEntries(club.players.filter((p) => p.starting).map((p) => [p.player.id, Number(p.player.nowCost)])),
          table: options.league && club.league ? club.league.table.map((r) => r.squadId) : null,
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
