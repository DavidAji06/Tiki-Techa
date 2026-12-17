import { IconName } from "@/components/Icon";
import { LeagueFixture } from "@/types/league";
import { MatchType, Plan } from "@/types/match";

/** The two league matches, described in the same words everywhere they appear. */
export const MATCH_TYPES: Record<MatchType, { name: string; rule: string; icon: IconName; counts: string[]; ignored: string }> = {
  SEASON: {
    name: "Season Match",
    rule: "Judged on the whole season",
    icon: "season",
    counts: [
      "Goals and assists all season for midfielders and forwards",
      "Clean sheets all season for keepers and defenders",
      "Club form: how he played in your last four matches in this league, worth up to 10% either way",
    ],
    ignored: "There's some luck on the day, so the better side doesn't always win.",
  },
  GAMEWEEK: {
    name: "Gameweek Match",
    rule: "Judged on this gameweek only",
    icon: "gameweek",
    counts: [
      "The real points your midfielders and forwards score this gameweek",
      "The real points your keeper and defenders score this gameweek",
    ],
    ignored: "Season totals, club form and luck don't count. A starter who doesn't play gets nothing.",
  },
};

export const PLANS: Record<Plan, { name: string; effect: string }> = {
  ATTACK: { name: "Attack", effect: "Attack 20% stronger, defence 20% weaker" },
  BALANCED: { name: "Balanced", effect: "No change to either" },
  DEFEND: { name: "Defend", effect: "Defence 20% stronger, attack 20% weaker" },
};

/** Mirrors GamePlan on the backend. */
export const PLAN_EFFECT: Record<Plan, [attack: number, defence: number]> = { ATTACK: [1.2, 0.8], BALANCED: [1, 1], DEFEND: [0.8, 1.2] };

/** Goals an attack is worth against a defence (mirrors MatchService and LeagueRatings): an average in a Season Match, rounded to the score in a Gameweek Match. */
export function worth(type: MatchType, attack: number, defence: number) {
  const ratio = (Math.max(attack, 0) + 1) / (Math.max(defence, 0) + 1);
  return type === "SEASON" ? Math.min(4, Math.max(0.2, 1.3 * ratio)) : Math.min(7, 1.6 * ratio);
}

/** "Saturday 19 December, 12:30" */
export const deadlineText = (iso: string) =>
  `${new Date(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}, ${new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;

/** When a league match is played, in a sentence. */
export function kickOffText(f: LeagueFixture) {
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  if (f.type === "SEASON") return f.locked ? "Being played now" : f.deadline ? `Kicks off ${deadlineText(f.deadline)}` : "Date to be confirmed";
  return f.lastKickoff ? `Played after the gameweek's last match, ${day(f.lastKickoff)}` : "Played after the gameweek's last match";
}

/** A league result from my side. mine is false if an AI manager played it before I took over the place. */
export function fixtureResult(f: LeagueFixture, mySquadId: number) {
  if (!f.match) return null;
  const [scored, conceded] = f.home ? [f.match.homeScore, f.match.awayScore] : [f.match.awayScore, f.match.homeScore];
  return {
    scored, conceded,
    outcome: scored > conceded ? ("W" as const) : scored < conceded ? ("L" as const) : ("D" as const),
    mine: (f.home ? f.match.homeSquad : f.match.awaySquad).id === mySquadId,
  };
}
