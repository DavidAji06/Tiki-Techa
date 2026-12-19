/**
 * The demo club: an in-browser stand-in for the backend, used only with DEMO_TOKEN. It answers the
 * same paths with the same shapes, and its match engine and AI squads are simplified copies of
 * MatchService, SeasonService and AiSquadBuilder. Players are invented; only club names are real. Time stands
 * still here: POST /api/demo/skip plays the league matches that are due next, with ?league= the next
 * evening of a private league, with ?to=end the rest of the season and with ?to=playoff the play-off's next evening.
 * The other two sides exist only as their champions and their averages.
 */
import { formOf } from "@/lib/form";
import { byStanding } from "@/lib/league";
import { PLAN_EFFECT, worth } from "@/lib/matchTypes";
import { SQUAD_LIMITS, bestXI, startingXIProblem } from "@/lib/positions";
import { pointsStrength, seasonNumber, seasonStrength } from "@/lib/ratings";
import { FixturePreview, League, LeagueFixture, LeagueRow, LeagueSettings, NextGameweek, PreviewSide, PrivateLeague } from "@/types/league";
import { HeadToHead, Match, MatchEvent, MatchType, Performance, Plan } from "@/types/match";
import { Player, PlayerGameweek } from "@/types/player";
import { Colours } from "@/lib/colours";
import { Honour, PlayOff, SeasonReview, Seasons, SideStanding } from "@/types/season";
import { AiLevel, SquadSummary } from "@/types/squad";
import { Transaction } from "@/types/transaction";

const TEAMS: [string, string][] = [
  ["Arsenal", "ARS"], ["Aston Villa", "AVL"], ["Bournemouth", "BOU"], ["Brentford", "BRE"], ["Brighton", "BHA"],
  ["Chelsea", "CHE"], ["Crystal Palace", "CRY"], ["Everton", "EVE"], ["Fulham", "FUL"], ["Leeds", "LEE"],
  ["Liverpool", "LIV"], ["Man City", "MCI"], ["Man Utd", "MUN"], ["Newcastle", "NEW"], ["Nott'm Forest", "NFO"],
  ["Sunderland", "SUN"], ["Spurs", "TOT"], ["West Ham", "WHU"], ["Wolves", "WOL"], ["Burnley", "BUR"],
];
const FIRST = "Tomas Idris Callum Mateo Yannick Ruben Kofi Elias Jonah Dario Marek Theo Luca Amadou Felix Noel Samir Iker Owen Rafael Emre Viktor Andre Kai Ismael Hugo Dele Anton Zeki Piers".split(" ");
const LAST = "Halvorsen Okoye Brandt Vasquez Moreau Tanaka Adeyemi Kovac Whitlock Santoro Lindqvist Barros Mensah Dunmore Petrov Castell Jansen Oduya Ferreira Novak Ashdown Bellamy Cisse Rourke Yilmaz Keller Duarte Sorensen Achebe Marchetti Holloway Ndiaye".split(" ");
const RIVALS = ["route1_rob", "halfspace_hana", "gegen_gary", "parkthebus", "false9_fran", "setpiece_sam", "thirdman_theo"];
// the AI managers in the other league places
const LEAGUE_AIS = ["Ada Ashcombe", "Alby Jessop", "Bea Stanmoor", "Cleo Coldwell", "Dex Merrow", "Edie Wexcombe", "Finn Garside", "Greta Oakhurst", "Ivo Tarrant", "Nell Kettering", "Otis Pennick", "Wren Hollins"];
const MY_ID = 1;
const PLACES = 20;
const FIRST_GAMEWEEK = 20;
const LAST_GAMEWEEK = 38;
const START_AT = 25; // the gameweek the demo opens on
const SEASON = 2; // the first one is over: only its titles are left
// the champions of the other two sides, who live only in the rivalry and the play-off
const OTHER_CHAMPIONS = [40, 41];
// level, squad quality and how much it gains from exploiting a weaker side, as in AiDifficulty
const AIS: [AiLevel, string, number, number][] = [["EASY", "ai_sunday_league", 0.45, 1], ["MEDIUM", "ai_mid_table", 0.7, 1.08], ["HARD", "ai_title_contender", 0.88, 1.15], ["EXPERT", "ai_invincibles", 1, 1.2]];

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const tenth = (n: number) => Math.round(n * 10) / 10;

interface DemoSquad { id: number; username: string; difficulty: AiLevel | null; inLeagues: boolean; budget: number; players: { id: number; bought: number; starting: boolean; captain: boolean }[] }
/** league is a private league's id and season which of its seasons; kickoff is set if it plays every evening. All are missing for the colour league. */
interface DemoFixture { league?: number; season?: number; kickoff?: string; /** the season whose play-off it is in */ playOff?: number; id: number; gameweek: number; type: MatchType; home: number; away: number; homePlan: Plan; awayPlan: Plan; locked: boolean; matchId: number | null }
interface DemoLeague extends LeagueSettings { id: number; code: string; owner: number; members: number[]; season: { number: number; finished: boolean; places: number[] } | null; champions: { season: number; squadId: number }[]; /** a league the visitor can find by its code */ hidden: boolean }
type Lineup = { id: number; captain: boolean }[];
interface State {
  colours: Colours;
  /** the first gameweek with matches still to play */
  gameweek: number;
  /** the first Saturday, when gameweek START_AT begins */
  startsAt: string;
  fixtures: DemoFixture[];
  leagues: DemoLeague[];
  /** everyone's XI at the current gameweek's deadline, by squad */
  lineups: Record<number, Lineup>;
  players: Player[];
  squads: DemoSquad[];
  matches: Match[];
  events: Record<number, MatchEvent[]>;
  performances: Record<number, (Omit<Performance, "player"> & { id: number })[]>;
  movements: Record<number, number>;
  /** how far prices have moved in the latest round of league matches */
  moved: Record<number, number>;
  transactions: Transaction[];
  /** titles won: the side is worked out when asked, as the visitor can change sides */
  honours: { season: number; squadId: number; playOff: boolean }[];
  /** set once the season is over; places are seeded */
  playOff: { season: number; places: number[]; champion: number | null } | null;
  nextId: number;
}

function makePlayers(rand: () => number): Player[] {
  const players: Player[] = [];
  const used = new Set<string>();
  TEAMS.forEach(([name, shortName], t) => {
    [1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4].forEach((positionId) => {
      let full = "";
      do full = `${FIRST[Math.floor(rand() * FIRST.length)]} ${LAST[Math.floor(rand() * LAST.length)]}`; while (used.has(full));
      used.add(full);
      const q = rand() ** 1.6;
      const front = positionId >= 3;
      players.push({
        id: players.length + 1,
        name: full,
        team: { id: t + 1, name, shortName },
        positionId,
        nowCost: tenth((positionId === 4 ? 5 : positionId === 3 ? 4.7 : 4) + q * (front ? 7.5 : 2.4)),
        totalPoints: Math.round(14 + q * 82 + rand() * 12),
        selectedByPercent: tenth(q * 40),
        minutes: Math.round(500 + q * 900),
        goalsScored: front ? Math.round(q * (positionId === 4 ? 13 : 8)) : Math.round(rand()),
        assists: front ? Math.round(q * 7 * rand()) : Math.round(rand() * 2),
        cleanSheets: Math.round(1 + q * 6),
        goalsConceded: Math.round(26 - q * 14),
      });
    });
  });
  return players;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const score = (p: Player) => (p.positionId >= 3 ? p.goalsScored + p.assists : p.cleanSheets - p.goalsConceded * 0.1);
/** The ratings friendlies are played with. */
const ratings = (xi: Player[], captain?: number) => seasonStrength(xi, captain);
const captainOf = (q: DemoSquad) => q.players.find((p) => p.captain)?.id;

// position and share of the target rating: a 4-3-3 with a star and some squad players
const SLOTS = [[4, 1.5], [3, 1.2], [4, 1], [3, 0.9], [4, 0.8], [3, 0.6], [1, 1], [2, 1], [2, 1], [2, 1], [2, 1]] as const;

/** Squad of the given quality (1 = the best £100m buys), with `noise` so that rivals differ. */
function makeSquad(id: number, username: string, difficulty: AiLevel | null, quality: number, players: Player[], rand: () => number, noise = 0): DemoSquad {
  const jitter = new Map(players.map((p) => [p.id, rand() * noise]));
  const pick = (value: (p: Player, share: number) => number) => {
    for (let costWeight = 0.001; ; costWeight += 0.05) {
      const chosen: Player[] = [];
      const add = (position: number, worth: (p: Player) => number) => {
        const open = players.filter((p) => p.positionId === position && !chosen.includes(p) && chosen.filter((c) => c.team.id === p.team.id).length < 3
          // shirts show surnames, so two the same in one squad would be confusing
          && !chosen.some((c) => c.name.split(" ")[1] === p.name.split(" ")[1]));
        chosen.push(open.reduce((best, p) => (worth(p) > worth(best) ? p : best)));
      };
      for (const [position, share] of SLOTS) add(position, (p) => value(p, share) + jitter.get(p.id)! - costWeight * p.nowCost);
      for (const position of [1, 2, 3, 3]) add(position, (p) => jitter.get(p.id)! * 0.1 - p.nowCost);
      const cost = chosen.reduce((n, p) => n + p.nowCost, 0);
      if (cost <= 100) return { chosen, cost };
    }
  };
  let squad = pick(score);
  if (quality < 1) {
    const best = ratings(squad.chosen.slice(0, 11));
    squad = pick((p, share) => -Math.abs(score(p) - share * quality * (p.positionId >= 3 ? best.attack : best.defence)));
  }
  const star = squad.chosen.slice(0, 11).filter((p) => p.positionId >= 3).reduce((best, p) => (score(p) > score(best) ? p : best));
  return { id, username, difficulty, inLeagues: LEAGUE_AIS.includes(username), budget: tenth(100 - squad.cost), players: squad.chosen.map((p, i) => ({ id: p.id, bought: p.nowCost, starting: i < 11, captain: p === star })) };
}

const startersOf = (q: DemoSquad): Lineup => q.players.filter((p) => p.starting).map((p) => ({ id: p.id, captain: p.captain }));

interface Setup { by: number | null; at: Date; prices: boolean; playOff?: number; league?: { id?: number; type: MatchType; gameweek: number | null; plans: [Plan, Plan]; lineups: [Lineup, Lineup] } }

/** One side of a league match: what it is judged on, before any game plan. */
function leagueStrength(s: State, squad: DemoSquad, lineup: Lineup, type: MatchType, gameweek: number, league?: number) {
  const xi = lineup.map((l) => s.players.find((p) => p.id === l.id)!);
  const captain = lineup.find((l) => l.captain)?.id;
  return type === "SEASON" ? seasonStrength(xi, captain, clubForm(s, squad, league)) : pointsStrength(xi, captain, (id) => week(xi.find((p) => p.id === id)!, gameweek).points);
}

function simulate(s: State, home: DemoSquad, away: DemoSquad, opts: Setup, rand: () => number): Match {
  const get = (id: number) => s.players.find((p) => p.id === id)!;
  const { league } = opts;
  const lineup = (q: DemoSquad) => (league ? league.lineups[q === home ? 0 : 1] : startersOf(q));
  const xi = (q: DemoSquad) => lineup(q).map((p) => get(p.id));
  const captain = (q: DemoSquad) => lineup(q).find((p) => p.captain)?.id;
  const goals = (attack: number, defence: number) => {
    const expected = worth(league?.type ?? "SEASON", attack, defence);
    if (league?.type === "GAMEWEEK") return Math.round(expected);
    let n = -1;
    for (let product = 1; product > Math.exp(-expected); n++) product *= rand();
    return n;
  };
  const strength = (q: DemoSquad) => {
    if (!league) return ratings(xi(q), captain(q));
    const before = leagueStrength(s, q, lineup(q), league.type, league.gameweek ?? 0, league.id);
    const [attack, defence] = PLAN_EFFECT[league.plans[q === home ? 0 : 1]];
    return { attack: before.attack * attack, defence: before.defence * defence };
  };
  const h = strength(home);
  const a = strength(away);
  if (!league) {
    // in a friendly the AI always hosts, and presses a weak defence or sits back against a weak attack
    const tactic = AIS.find(([level]) => level === home.difficulty)?.[3] ?? 1;
    if (a.defence < a.attack) h.attack *= tactic;
    else h.defence *= tactic;
  }
  const form = league?.type === "SEASON" ? { ...clubForm(s, home, league.id), ...clubForm(s, away, league.id) } : {};
  const match: Match = {
    id: s.nextId++,
    homeScore: goals(h.attack, a.defence),
    awayScore: goals(a.attack, h.defence),
    playedAt: opts.at.toISOString(),
    pricesUpdated: opts.prices,
    homeSquad: { id: home.id, user: { id: home.id, username: home.username } },
    awaySquad: { id: away.id, user: { id: away.id, username: away.username } },
    league: Boolean(league),
    initiatedBySquadId: opts.by,
    type: league?.type ?? null,
    gameweek: league?.gameweek ?? null,
    privateLeagueId: league?.id ?? null,
    playOff: opts.playOff ?? null,
    homePoints: league?.type === "GAMEWEEK" ? xi(home).reduce((n, p) => n + week(p, league.gameweek!).points, 0) : null,
    awayPoints: league?.type === "GAMEWEEK" ? xi(away).reduce((n, p) => n + week(p, league.gameweek!).points, 0) : null,
    homeAttack: league ? h.attack : null, homeDefense: league ? h.defence : null, homePlan: league?.plans[0] ?? null,
    awayAttack: league ? a.attack : null, awayDefense: league ? a.defence : null, awayPlan: league?.plans[1] ?? null,
  };
  const events: MatchEvent[] = [];
  const priceChanges = new Map<number, number>();
  const minute = () => Math.floor(rand() * 90) + 1;
  for (const [squad, count, homeSide] of [[home, match.homeScore, true], [away, match.awayScore, false]] as const) {
    const team = xi(squad);
    const front = team.filter((p) => p.positionId >= 3);
    for (let i = 0; i < count; i++) {
      // in a Gameweek Match the goals go to whoever scored the most real points
      const weight = (x: Player) => (league?.type === "GAMEWEEK" ? Math.max(0, week(x, league.gameweek!).points) ** 2 + 0.01 : 1);
      let roll = rand() * front.reduce((n, x) => n + weight(x), 0);
      const p = front.find((x) => (roll -= weight(x)) < 0) ?? front[0];
      const others = front.filter((x) => x !== p);
      const creator = rand() < 0.75 ? others[Math.floor(rand() * others.length)] : null;
      events.push({ id: s.nextId++, minute: minute(), eventType: "GOAL", player: { id: p.id, name: p.name }, homeSide, assistPlayer: creator && { id: creator.id, name: creator.name } });
    }
    if (league?.type !== "GAMEWEEK") for (const p of team) if (rand() < 0.06) events.push({ id: s.nextId++, minute: minute(), eventType: "YELLOW_CARD", player: { id: p.id, name: p.name }, homeSide });
    if (opts.prices) {
      for (const p of team) {
        const scored = events.some((e) => e.eventType === "GOAL" && e.player.id === p.id);
        const wanted = (p.totalPoints > 62 ? 0.1 : p.totalPoints < 34 ? -0.1 : 0) + (scored ? 0.1 : 0);
        // as on the server, nobody moves more than 0.3 a day; here that's a round of matches
        const delta = tenth(Math.min(0.3, Math.max(-0.3, (s.moved[p.id] ?? 0) + wanted)) - (s.moved[p.id] ?? 0));
        s.moved[p.id] = tenth((s.moved[p.id] ?? 0) + delta);
        p.nowCost = tenth(p.nowCost + delta);
        priceChanges.set(p.id, tenth((priceChanges.get(p.id) ?? 0) + delta));
        s.movements[p.id] = tenth((s.movements[p.id] ?? 0) + delta);
      }
    }
  }
  s.events[match.id] = events;
  s.performances[match.id] = ([[home, match.homeScore, match.awayScore, true], [away, match.awayScore, match.homeScore, false]] as const).flatMap(([squad, scored, conceded, homeSide]) =>
    xi(squad).map((p) => {
      const ours = events.filter((e) => e.homeSide === homeSide);
      const made = ours.filter((e) => e.eventType === "GOAL" && e.player.id === p.id).length;
      const assists = ours.filter((e) => e.assistPlayer?.id === p.id).length;
      // the same formula as PerformanceRatings
      const rating = 6.3 + rand() * 1.2 - 0.6 + made * 1.1 + assists * 0.7 + (p.positionId < 3 ? (conceded ? -0.3 * (conceded - 1) : 0.9) : 0) + Math.sign(scored - conceded) * 0.3
        - (ours.some((e) => e.eventType === "YELLOW_CARD" && e.player.id === p.id) ? 0.3 : 0);
      const points = league?.type === "GAMEWEEK" ? week(p, league.gameweek!).points : null;
      return { id: p.id, homeSide, captain: p.id === captain(squad), rating: tenth(Math.min(10, Math.max(3, points === null ? rating : 5.2 + points * 0.4))), goals: made, assists,
        priceChange: priceChanges.get(p.id) ?? 0, gameweekPoints: points, clubForm: league?.type === "SEASON" ? form[p.id] ?? 0 : null };
    })).sort((x, y) => y.rating - x.rating || y.goals - x.goals || y.assists - x.assists);
  s.matches.push(match);
  return match;
}

/** As in LeagueRatings: up to 10% for how a player's last four matches in this league went. AI managers have none. */
function clubForm(s: State, squad: DemoSquad, league?: number): Record<number, number> {
  if (squad.difficulty) return {};
  const ratings = new Map<number, number[]>();
  for (const m of [...s.matches].reverse()) {
    if (!m.type || m.playOff || m.privateLeagueId !== (league ?? null) || (m.homeSquad.id !== squad.id && m.awaySquad.id !== squad.id)) continue;
    for (const p of s.performances[m.id]) {
      if (p.homeSide !== (m.homeSquad.id === squad.id)) continue;
      const his = ratings.get(p.id) ?? [];
      if (his.length < 4) ratings.set(p.id, [...his, p.rating]);
    }
  }
  return Object.fromEntries([...ratings].map(([id, his]) => [id, Math.round(Math.min(0.1, Math.max(-0.1, (mean(his) - 6.5) * 0.08)) * 1000) / 1000]));
}

/** The same fixture list as FixtureList on the backend. */
function round(n: number, places: number): [home: number, away: number][] {
  const half = places % 2 ? places : places - 1;
  const turn = n % half;
  return Array.from({ length: (half + 1) / 2 }, (_, i): [number, number] => {
    const one = (turn + i) % half;
    const other = i === 0 ? half : (turn + half - i) % half;
    return (i === 0 ? turn % 2 === 0 : i % 2 === 0) !== (Math.floor(n / half) % 2 === 1) ? [one, other] : [other, one];
  }).filter(([home, away]) => home < places && away < places);
}

const PLAN_LIST: Plan[] = ["ATTACK", "BALANCED", "DEFEND"];

/** The XI a squad has when a deadline passes. A lineup nobody fixed in time is picked by the game. */
function lockedXI(s: State, q: DemoSquad): Lineup {
  const get = (id: number) => s.players.find((x) => x.id === id)!;
  if (startingXIProblem(startersOf(q).map((p) => get(p.id).positionId)) === null) return startersOf(q);
  return bestXI(q.players.map((p) => get(p.id))).map((p) => ({ id: p.id, captain: false }));
}

function lock(f: DemoFixture, rand: () => number) {
  f.locked = true;
  if (f.home !== MY_ID) f.homePlan = PLAN_LIST[Math.floor(rand() * 3)];
  if (f.away !== MY_ID) f.awayPlan = PLAN_LIST[Math.floor(rand() * 3)];
}

/** Crowns a champion in every private league whose last match has been played. */
function finishLeagues(s: State) {
  for (const l of s.leagues) {
    if (!l.season || l.season.finished || seasonOf(s, l).some((f) => f.matchId === null)) continue;
    l.season.finished = true;
    l.champions.unshift({ season: l.season.number, squadId: table(s, l.season.places, seasonOf(s, l))[0].squadId });
  }
}

const seasonOf = (s: State, l: DemoLeague) => s.fixtures.filter((f) => f.league === l.id && f.season === l.season?.number);

/** The next evening in a private league. */
function playEvening(s: State, l: DemoLeague, at: Date, rand: () => number) {
  const left = seasonOf(s, l).filter((f) => f.matchId === null);
  for (const f of left.filter((x) => x.gameweek === left[0].gameweek)) {
    const [home, away] = [f.home, f.away].map((id) => s.squads.find((q) => q.id === id)!);
    lock(f, rand);
    f.matchId = simulate(s, home, away, { by: null, at, prices: false, league: { id: l.id, type: "SEASON", gameweek: null, plans: [f.homePlan, f.awayPlan], lineups: [lockedXI(s, home), lockedXI(s, away)] } }, rand).id;
  }
  finishLeagues(s);
}

/** Opens a private league's next season. from is its first evening, for one that plays every evening. */
function startSeason(s: State, l: DemoLeague, from: Date, rand: () => number): string | null {
  const ai = s.squads.filter((q) => q.inLeagues).map((q) => q.id).sort(() => rand() - 0.5);
  const places = [...l.members, ...(l.fillWithAi ? ai.slice(0, l.size - l.members.length) : [])].sort(() => rand() - 0.5);
  if (places.length < 2) return "It takes at least two managers. Share the code, or let AI managers fill the empty places";
  const rounds = l.meetings * (places.length % 2 ? places.length : places.length - 1);
  const first = s.gameweek + (s.fixtures.some((f) => !f.kickoff && f.gameweek === s.gameweek && f.locked) ? 1 : 0);
  if (l.pace === "GAMEWEEK" && first + Math.ceil(rounds / 2) - 1 > 38) return `This season needs ${Math.ceil(rounds / 2)} gameweeks, but the Premier League has only ${39 - first} left. Play each other fewer times, or every evening`;
  l.season = { number: (l.season?.number ?? 0) + 1, finished: false, places };
  for (let n = 0; n < rounds; n++) {
    const evening = new Date(from);
    evening.setDate(evening.getDate() + n);
    for (const [home, away] of round(n, places.length)) {
      s.fixtures.push({ league: l.id, season: l.season.number, id: s.nextId++, gameweek: l.pace === "EVENING" ? n + 1 : first + Math.floor(n / 2), type: l.pace === "EVENING" || n % 2 === 0 ? "SEASON" : "GAMEWEEK",
        home: places[home], away: places[away], homePlan: "BALANCED", awayPlan: "BALANCED", locked: false, matchId: null, ...(l.pace === "EVENING" && { kickoff: evening.toISOString() }) });
    }
  }
  return null;
}

/** 8pm tonight, or tomorrow once it's getting late. */
function nextEvening() {
  const at = new Date();
  if (at.getHours() >= 19) at.setDate(at.getDate() + 1);
  at.setHours(20, 0, 0, 0);
  return at;
}

/** Locks the current gameweek and plays its Season Matches or, if that's done, its Gameweek Matches. */
function advance(s: State, at: Date, prices: boolean, rand: () => number) {
  const squad = (id: number) => s.squads.find((q) => q.id === id)!;
  const pair = s.fixtures.filter((f) => f.gameweek === s.gameweek && !f.kickoff);
  const type: MatchType = pair.some((f) => !f.locked) ? "SEASON" : "GAMEWEEK";
  if (type === "SEASON") {
    for (const q of s.squads) s.lineups[q.id] = lockedXI(s, q);
    for (const f of pair) lock(f, rand);
  }
  s.moved = {};
  for (const f of pair.filter((x) => x.type === type)) {
    const [home, away] = [squad(f.home), squad(f.away)];
    f.matchId = simulate(s, home, away, { by: null, at, prices: prices && !f.league && !(home.difficulty && away.difficulty),
      league: { id: f.league, type, gameweek: f.gameweek, plans: [f.homePlan, f.awayPlan], lineups: [s.lineups[home.id], s.lineups[away.id]] } }, rand).id;
  }
  if (type === "GAMEWEEK") s.gameweek++;
  finishLeagues(s);
  if (s.gameweek > LAST_GAMEWEEK && !s.playOff) crown(s);
}

const colourPlaces = (s: State) => s.squads.slice(0, PLACES).map((q) => q.id);
const colourFixtures = (s: State) => s.fixtures.filter((f) => !f.league && !f.playOff);
/** As on the server: the best real manager. */
const championOf = (rows: LeagueRow[]) => rows.find((r) => !r.ai) ?? rows[0];
/** The other sides' champions' records, made up to keep pace with the visitor's league. */
const otherRecord = (id: number, played: number) => ({ played, points: Math.round(played * (id === OTHER_CHAMPIONS[0] ? 2.15 : 1.95)) });

/** The end of the season: the visitor's side crowns its champion, and the three champions meet over three evenings. */
function crown(s: State) {
  const rows = standings(s, colourPlaces(s), colourFixtures(s));
  const champion = championOf(rows);
  const points = new Map([[champion.squadId, champion.points], ...OTHER_CHAMPIONS.map((id) => [id, otherRecord(id, champion.played).points] as [number, number])]);
  const places = [...points.keys()].sort((a, b) => points.get(b)! - points.get(a)!);
  s.honours.unshift(...[champion.squadId, ...OTHER_CHAMPIONS].map((squadId) => ({ season: SEASON, squadId, playOff: false })));
  s.playOff = { season: SEASON, places, champion: null };
  const first = nextEvening();
  first.setDate(first.getDate() + 1);
  for (let n = 0; n < 3; n++) {
    const evening = new Date(first);
    evening.setDate(evening.getDate() + n);
    for (const [home, away] of round(n, 3)) {
      s.fixtures.push({ playOff: SEASON, id: s.nextId++, gameweek: n + 1, type: "SEASON", kickoff: evening.toISOString(), home: places[home], away: places[away], homePlan: "BALANCED", awayPlan: "BALANCED", locked: false, matchId: null });
    }
  }
}

/** The play-off's next evening. */
function playPlayOff(s: State, at: Date, rand: () => number) {
  const left = s.fixtures.filter((f) => f.playOff && f.matchId === null);
  if (!s.playOff || !left.length) return;
  for (const f of left.filter((x) => x.gameweek === left[0].gameweek)) {
    const [home, away] = [f.home, f.away].map((id) => s.squads.find((q) => q.id === id)!);
    lock(f, rand);
    f.matchId = simulate(s, home, away, { by: null, at, prices: false, playOff: s.playOff.season, league: { type: "SEASON", gameweek: null, plans: [f.homePlan, f.awayPlan], lineups: [lockedXI(s, home), lockedXI(s, away)] } }, rand).id;
  }
  if (s.fixtures.every((f) => !f.playOff || f.matchId !== null)) {
    s.playOff.champion = table(s, s.playOff.places, s.fixtures.filter((f) => f.playOff))[0].squadId;
    s.honours.unshift({ season: s.playOff.season, squadId: s.playOff.champion, playOff: true });
  }
}

/** The two sides the visitor isn't on. */
const otherSides = (s: State) => (["TEMPO", "RIOT", "BASTION"] as Colours[]).filter((c) => c !== s.colours);
const sideOfSquad = (s: State, id: number): Colours => (id === OTHER_CHAMPIONS[0] ? otherSides(s)[0] : id === OTHER_CHAMPIONS[1] ? otherSides(s)[1] : s.colours);

/** Averages from the visitor's league, made-up ones for the other sides, compared as RivalryService does. */
function sides(s: State, played: Map<number, number[]>, managers: number): SideStanding[] {
  const byGameweek = new Map<Colours, Map<number, number>>([[s.colours, new Map([...played].map(([g, p]) => [g, mean(p)]))]]);
  otherSides(s).forEach((c, i) => byGameweek.set(c, new Map([...played].map(([g, p]) => [g, Math.round(mean(p) * (0.86 + rng(g * 31 + i * 7)() * 0.3 - i * 0.03) * 10) / 10]))));
  const won = new Map<Colours, number>();
  for (const g of played.keys()) {
    const best = Math.max(...[...byGameweek.values()].map((m) => m.get(g)!));
    const top = [...byGameweek].filter(([, m]) => m.get(g) === best);
    if (top.length === 1) won.set(top[0][0], (won.get(top[0][0]) ?? 0) + 1);
  }
  const last = Math.max(0, ...played.keys());
  return [...byGameweek].map(([colours, m], i): SideStanding => ({
    colours, managers: [managers, 11, 6][i], ai: false, average: m.size ? Math.round(mean([...m.values()]) * 10) / 10 : null,
    lastGameweek: m.size ? m.get(last)! : null, gameweeksWon: won.get(colours) ?? 0, gameweeks: m.size,
  })).sort((a, b) => (b.average ?? -1) - (a.average ?? -1));
}

/** GET /api/seasons */
function seasonsInfo(s: State): Seasons {
  const squad = (id: number) => s.squads.find((q) => q.id === id)!;
  const honours: Honour[] = s.honours.map((h) => ({ season: h.season, colours: h.playOff ? null : sideOfSquad(s, h.squadId), squadId: h.squadId, username: squad(h.squadId).username, ai: false }));
  const played = new Map<number, number[]>();
  const real = new Set<number>();
  for (const m of s.matches) {
    if (m.type !== "GAMEWEEK" || m.privateLeagueId || m.homePoints === null) continue;
    for (const [side, points] of [[m.homeSquad.id, m.homePoints], [m.awaySquad.id, m.awayPoints!]] as const) {
      if (squad(side).difficulty) continue;
      real.add(side);
      played.set(m.gameweek!, [...(played.get(m.gameweek!) ?? []), points]);
    }
  }
  const over = s.gameweek > LAST_GAMEWEEK;
  const leader = championOf(standings(s, colourPlaces(s), colourFixtures(s)));
  const current: SeasonReview = {
    number: SEASON, firstGameweek: FIRST_GAMEWEEK, lastGameweek: LAST_GAMEWEEK, finished: over, sides: sides(s, played, real.size),
    champions: [{ colours: s.colours, squadId: leader.squadId, username: leader.username, ai: leader.ai, points: leader.points, played: leader.played, decided: over },
      ...OTHER_CHAMPIONS.map((id) => ({ colours: sideOfSquad(s, id), squadId: id, username: squad(id).username, ai: false, ...otherRecord(id, leader.played), decided: over }))],
    playOff: s.playOff && playOffInfo(s),
  };
  // the first season is long over: its averages and play-off are made up
  const first = honours.filter((h) => h.season === 1 && h.colours);
  const row = (h: Honour, points: number, gf: number, ga: number, form: string): LeagueRow => ({ squadId: h.squadId, username: h.username, ai: false, played: 2, won: form.split("W").length - 1, drawn: form.split("D").length - 1, lost: form.split("L").length - 1, goalsFor: gf, goalsAgainst: ga, points, form, previousPosition: 0 });
  const previous: SeasonReview = {
    number: 1, firstGameweek: 1, lastGameweek: 19, finished: true,
    sides: [{ colours: otherSides(s)[0], managers: 9, ai: false, average: 47.2, lastGameweek: 51.6, gameweeksWon: 9, gameweeks: 19 },
      { colours: s.colours, managers: 7, ai: false, average: 45.8, lastGameweek: 39.1, gameweeksWon: 6, gameweeks: 19 },
      { colours: otherSides(s)[1], managers: 5, ai: false, average: 44.9, lastGameweek: 47.0, gameweeksWon: 4, gameweeks: 19 }],
    champions: first.map((h, i) => ({ colours: h.colours!, squadId: h.squadId, username: h.username, ai: false, points: [79, 82, 71][i], played: 38, decided: true })),
    playOff: { finished: true, championSquadId: OTHER_CHAMPIONS[0], fixtures: [], mine: [],
      table: [row(first[1], 6, 5, 2, "WW"), row(first[0], 3, 4, 4, "LW"), row(first[2], 0, 2, 5, "LL")] },
  };
  return { seasons: [current, previous], honours };
}

function playOffInfo(s: State): PlayOff {
  const squad = (id: number) => s.squads.find((q) => q.id === id)!;
  const fixtures = s.fixtures.filter((f) => f.playOff);
  return {
    finished: s.playOff!.champion !== null, championSquadId: s.playOff!.champion,
    table: standings(s, s.playOff!.places, fixtures),
    fixtures: fixtures.map((f) => ({ id: f.id, matchday: f.gameweek, kickoff: f.kickoff!, homeSquadId: f.home, homeUsername: squad(f.home).username, awaySquadId: f.away, awayUsername: squad(f.away).username, locked: f.locked, match: s.matches.find((m) => m.id === f.matchId) ?? null })),
    mine: fixtures.filter((f) => f.home === MY_ID || f.away === MY_ID).map((f) => fixtureInfo(s, f)),
  };
}

function create(): State {
  const rand = rng(2026);
  const players = makePlayers(rand);
  const squads = [
    makeSquad(MY_ID, "demo_manager", null, 0.72, players, rand, 2),
    ...RIVALS.map((r, i) => makeSquad(i + 2, r, null, 0.5 + rand() * 0.35, players, rand, 3)),
    ...LEAGUE_AIS.map((name, i) => {
      const quality = 0.45 + (0.5 * ((i * 7) % 12)) / 11;
      return makeSquad(20 + i, name, quality < 0.6 ? "EASY" : quality < 0.75 ? "MEDIUM" : quality < 0.9 ? "HARD" : "EXPERT", quality, players, rand, 2);
    }),
    ...AIS.map(([level, name, quality], i) => makeSquad(90 + i, name, level, quality, players, rand)),
    makeSquad(OTHER_CHAMPIONS[0], "longball_lena", null, 0.8, players, rand, 3),
    makeSquad(OTHER_CHAMPIONS[1], "lowblock_luis", null, 0.75, players, rand, 3),
  ];
  const now = Date.now();
  const saturday = new Date(now);
  saturday.setDate(saturday.getDate() + ((6 - saturday.getDay() + 7) % 7 || 7));
  saturday.setHours(12, 30, 0, 0);
  const s: State = { colours: "TEMPO", gameweek: FIRST_GAMEWEEK, startsAt: saturday.toISOString(), fixtures: [], leagues: [], lineups: {}, players, squads, matches: [], events: {}, performances: {}, movements: {}, moved: {}, transactions: [], nextId: 1,
    honours: [{ season: 1, squadId: OTHER_CHAMPIONS[0], playOff: true }, { season: 1, squadId: 5, playOff: false }, { season: 1, squadId: OTHER_CHAMPIONS[0], playOff: false }, { season: 1, squadId: OTHER_CHAMPIONS[1], playOff: false }], playOff: null };
  const places = squads.slice(0, PLACES).map((q) => q.id).sort(() => rand() - 0.5);
  for (let n = 0; n < 2 * (PLACES - 1); n++) {
    for (const [home, away] of round(n, PLACES)) {
      s.fixtures.push({ id: s.nextId++, gameweek: FIRST_GAMEWEEK + Math.floor(n / 2), type: n % 2 ? "GAMEWEEK" : "SEASON", home: places[home], away: places[away], homePlan: "BALANCED", awayPlan: "BALANCED", locked: false, matchId: null });
    }
  }
  // two private leagues: friends in the middle of their second season, and one to join with its code
  const friendly = rng(77);
  const friends: DemoLeague = { id: s.nextId++, name: "The Back Post", code: "PST4KZ", owner: 4, size: 20, fillWithAi: false, pace: "EVENING", meetings: 2, members: [4, MY_ID, 2, 3, 6, 8], season: { number: 1, finished: true, places: [] }, champions: [{ season: 1, squadId: 3 }], hidden: false };
  const oranges: DemoLeague = { id: s.nextId++, name: "Half-time Oranges", code: "TECHA7", owner: 5, size: 8, fillWithAi: true, pace: "GAMEWEEK", meetings: 2, members: [5, 7, 8], season: null, champions: [], hidden: true };
  s.leagues = [friends, oranges];
  const evening = nextEvening();
  evening.setDate(evening.getDate() - 4);
  startSeason(s, friends, evening, friendly);
  for (let i = 0; i < 4; i++) {
    playEvening(s, friends, evening, friendly);
    evening.setDate(evening.getDate() + 1);
  }
  startSeason(s, oranges, evening, friendly);
  while (s.gameweek < START_AT) {
    const days = (START_AT - s.gameweek) * 7;
    const last = s.gameweek === START_AT - 1;
    advance(s, new Date(saturday.getTime() - days * 24 * 3600e3), last, rand);
    // the latest Gameweek Matches finished while you were away
    advance(s, new Date(last ? now - 35 * 60e3 : saturday.getTime() - (days - 2) * 24 * 3600e3), last, rand);
  }
  s.transactions = squads[0].players.map((p, i) => ({ id: s.nextId++, type: "BUY", price: p.bought, timestamp: new Date(now - (300 - i) * 3600e3).toISOString(), player: players.find((x) => x.id === p.id)! }));
  return s;
}

const KEY = "demo-club-v7";
let state: State | null = null;
function current(): State {
  if (state) return state;
  try { state = JSON.parse(sessionStorage.getItem(KEY) ?? "null"); } catch { /* start fresh */ }
  if (state) {
    // JSON copies lose identity: transactions must point at the live player again
    for (const t of state.transactions) t.player = state.players.find((p) => p.id === t.player.id)!;
  }
  return (state ??= create());
}
function persist() {
  try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch { /* memory only */ }
}
export function resetDemo() {
  state = create();
  persist();
}

function table(s: State, places: number[], fixtures: DemoFixture[], until?: Date): LeagueRow[] {
  const matches = new Map(s.matches.map((m) => [m.id, m]));
  const played = fixtures.filter((f) => f.matchId !== null && !(until && new Date(matches.get(f.matchId)!.playedAt) >= until));
  return places.map((id) => {
    const q = s.squads.find((x) => x.id === id)!;
    const row: LeagueRow = { squadId: q.id, username: q.username, ai: q.difficulty !== null, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, points: 0, form: "", previousPosition: 0 };
    for (const f of played) {
      if (f.home !== id && f.away !== id) continue;
      const m = matches.get(f.matchId!)!;
      const gf = f.home === id ? m.homeScore : m.awayScore;
      const ga = f.home === id ? m.awayScore : m.homeScore;
      row.played++; row.goalsFor += gf; row.goalsAgainst += ga;
      if (gf > ga) { row.won++; row.points += 3; row.form += "W"; }
      else if (gf === ga) { row.drawn++; row.points++; row.form += "D"; }
      else { row.lost++; row.form += "L"; }
    }
    row.form = row.form.slice(-5);
    return row;
  }).sort(byStanding);
}

/** The table, with where everyone stood at the start of today. */
function standings(s: State, places: number[], fixtures: DemoFixture[]) {
  const before = table(s, places, fixtures, new Date(new Date().toDateString())).map((r) => r.squadId);
  return table(s, places, fixtures).map((r) => ({ ...r, previousPosition: before.indexOf(r.squadId) + 1 }));
}

function leagueInfo(s: State, l: DemoLeague): PrivateLeague {
  const squad = (id: number) => s.squads.find((q) => q.id === id)!;
  const fixtures = seasonOf(s, l);
  return {
    id: l.id, name: l.name, code: l.code, size: l.size, fillWithAi: l.fillWithAi, pace: l.pace, meetings: l.meetings, ownerSquadId: l.owner,
    members: l.members.map((id) => ({ squadId: id, username: squad(id).username })),
    season: l.season && { number: l.season.number, finished: l.season.finished, joined: l.season.places.includes(MY_ID), table: standings(s, l.season.places, fixtures),
      fixtures: fixtures.filter((f) => f.home === MY_ID || f.away === MY_ID).map((f) => fixtureInfo(s, f)), clubForm: clubForm(s, s.squads[0], l.id) },
    champions: l.champions.map((c) => ({ ...c, username: squad(c.squadId).username, ai: squad(c.squadId).difficulty !== null })),
  };
}

/** Hands a place in a private league's season to someone else, points and all. */
function handOver(s: State, l: DemoLeague, from: number, to: number) {
  l.season!.places = l.season!.places.map((id) => (id === from ? to : id));
  for (const f of seasonOf(s, l)) {
    if (f.home === from) f.home = to;
    if (f.away === from) f.away = to;
  }
}

/** When a gameweek starts, and when its last match kicks off two days later. */
function dates(s: State, gameweek: number) {
  const start = new Date(s.startsAt);
  start.setDate(start.getDate() + (gameweek - START_AT) * 7);
  const last = new Date(start);
  last.setDate(last.getDate() + 2);
  last.setHours(20, 0, 0, 0);
  return { deadline: start.toISOString(), lastKickoff: last.toISOString() };
}

function fixtureInfo(s: State, f: DemoFixture): LeagueFixture {
  const home = f.home === MY_ID;
  const opponent = s.squads.find((q) => q.id === (home ? f.away : f.home))!;
  return { id: f.id, gameweek: f.gameweek, type: f.type, home, opponentSquadId: opponent.id, opponentUsername: opponent.username, opponentAi: opponent.difficulty !== null,
    ...(f.kickoff ? { deadline: f.kickoff, lastKickoff: null } : dates(s, f.gameweek)), locked: f.locked, plan: home ? f.homePlan : f.awayPlan, match: s.matches.find((m) => m.id === f.matchId) ?? null };
}

/** An invented gameweek for a player, in keeping with his season: better players score more, and most have the odd quiet week. */
function week(p: Player, gameweek: number): PlayerGameweek {
  const rand = rng(p.id * 97 + gameweek * 1013);
  const minutes = rand() < 0.12 ? 0 : 90 - Math.floor(rand() * 3) * 10;
  const goals = minutes && p.positionId >= 3 && rand() < p.goalsScored / 20 ? 1 : 0;
  const assists = minutes && rand() < p.assists / 20 ? 1 : 0;
  return { playerId: p.id, gameweek, minutes, goals, assists, points: minutes ? 2 + goals * 5 + assists * 3 + Math.round(rand() * (p.totalPoints / 25)) : 0 };
}
const recentWeeks = (s: State, p: Player) => [5, 4, 3, 2, 1].map((ago) => week(p, s.gameweek - ago));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
/** Everyone in your league wears your colours. */
const sideOf = (s: State, q: DemoSquad): Colours | null => (q.difficulty && !q.inLeagues ? null : sideOfSquad(s, q.id));

const text = (body: string, status = 200) => new Response(body, { status });

export async function demoFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await new Promise((r) => setTimeout(r, 180));
  const s = current();
  const url = new URL(input, "http://demo");
  const path = url.pathname;
  const body = typeof init.body === "string" ? JSON.parse(init.body) : {};
  const me = s.squads[0];
  const player = (id: number) => s.players.find((p) => p.id === id);
  const ready = (q: DemoSquad) => startingXIProblem(q.players.filter((p) => p.starting).map((p) => player(p.id)!.positionId)) === null;

  if (path === "/api/account") return json({ username: me.username, colours: s.colours });
  if (path === "/api/account/colours") {
    s.colours = body.colours;
    persist();
    return json({ username: me.username, colours: s.colours });
  }
  const mine = () => s.fixtures.filter((f) => f.home === MY_ID || f.away === MY_ID);
  const planOf = path.match(/^\/api\/league\/fixtures\/(\d+)\/plan$/);
  if (planOf) {
    const f = mine().find((x) => x.id === Number(planOf[1]));
    if (!f) return text("Fixture not found", 404);
    if (f.locked) return text("The deadline has passed, so this game plan can't change", 409);
    if (f.home === MY_ID) f.homePlan = body.plan;
    else f.awayPlan = body.plan;
    persist();
    return text("Game plan saved");
  }
  if (path.startsWith("/api/private-leagues")) {
    const [, , , a, b, c] = path.split("/");
    const done = (l: DemoLeague) => { persist(); return json(leagueInfo(s, l)); };
    if (init.method === undefined || init.method === "GET") return json(s.leagues.filter((l) => !l.hidden).map((l) => leagueInfo(s, l)));
    if (!ready(me)) return text("Pick a full starting XI first", 409);
    const settings = (): LeagueSettings => ({ name: String(body.name).trim(), size: body.fillWithAi ? body.size : PLACES, fillWithAi: body.fillWithAi, pace: body.pace, meetings: body.meetings });
    if (init.method === "POST" && !a) {
      // a few rivals are always up for it, so the lobby isn't empty
      const league: DemoLeague = { ...settings(), id: s.nextId++, code: Array.from({ length: 6 }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 31)]).join(""), owner: MY_ID, members: [MY_ID, 2, 4, 5], season: null, champions: [], hidden: false };
      s.leagues.push(league);
      return done(league);
    }
    if (a === "join") {
      const league = s.leagues.find((l) => l.code === String(body.code).toUpperCase().replace(/[^A-Z0-9]/g, ""));
      if (!league) return text("No league has that code. In the demo, try TECHA7", 404);
      league.hidden = false;
      if (!league.members.includes(MY_ID)) {
        league.members.push(MY_ID);
        const ai = league.season && !league.season.finished ? standings(s, league.season.places, seasonOf(s, league)).filter((r) => r.ai) : [];
        if (ai.length) handOver(s, league, ai[Math.floor(ai.length / 2)].squadId, MY_ID);
      }
      return done(league);
    }
    const league = s.leagues.find((l) => l.id === Number(a) && !l.hidden);
    if (!league) return text("League not found", 404);
    if (init.method === "PUT") { Object.assign(league, settings()); return done(league); }
    if (b === "start") {
      const problem = startSeason(s, league, nextEvening(), Math.random);
      return problem ? text(problem, 409) : done(league);
    }
    if (b === "members") {
      const leaving = Number(c);
      league.members = league.members.filter((id) => id !== leaving);
      if (league.season && !league.season.finished && league.season.places.includes(leaving)) {
        handOver(s, league, leaving, s.squads.find((q) => q.inLeagues && !league.season!.places.includes(q.id))!.id);
      }
      if (leaving === MY_ID) {
        league.hidden = true;
        league.owner = league.members[0] ?? MY_ID;
      }
      persist();
      return new Response(null, { status: 204 });
    }
  }
  if (init.method === "POST" || init.method === "PATCH") {
    if (path === "/api/demo/skip") {
      const evening = s.leagues.find((l) => l.id === Number(url.searchParams.get("league")));
      const to = url.searchParams.get("to");
      if (to === "end") {
        for (let i = 0; i < 80 && s.gameweek <= LAST_GAMEWEEK; i++) advance(s, new Date(), true, Math.random);
      } else if (to === "playoff") {
        playPlayOff(s, new Date(), Math.random);
      } else if (evening) {
        if (evening.season && !evening.season.finished) playEvening(s, evening, new Date(), Math.random);
      } else if (s.fixtures.some((f) => !f.kickoff && f.matchId === null)) advance(s, new Date(), true, Math.random);
      persist();
      return text("Done");
    }
    if (path === "/api/transfers/buy") {
      const p = player(body.playerId);
      if (!p) return text("Player not found", 400);
      const own = me.players.map((x) => player(x.id)!);
      if (own.includes(p)) return text("Player already in squad", 400);
      if (p.nowCost > me.budget) return text("Insufficient budget", 400);
      if (own.filter((x) => x.positionId === p.positionId).length >= SQUAD_LIMITS[p.positionId]) return text("Position limit reached for this squad", 400);
      if (own.filter((x) => x.team.id === p.team.id).length >= 3) return text("Maximum 3 players from the same team already reached", 400);
      me.budget = tenth(me.budget - p.nowCost);
      me.players.push({ id: p.id, bought: p.nowCost, starting: false, captain: false });
      s.transactions.push({ id: s.nextId++, type: "BUY", price: p.nowCost, timestamp: new Date().toISOString(), player: p });
      persist();
      return text("Player bought");
    }
    if (path === "/api/transfers/sell") {
      const p = player(body.playerId);
      if (!p || !me.players.some((x) => x.id === p.id)) return text("Player not in squad", 400);
      me.budget = tenth(me.budget + p.nowCost);
      me.players = me.players.filter((x) => x.id !== p.id);
      s.transactions.push({ id: s.nextId++, type: "SELL", price: p.nowCost, timestamp: new Date().toISOString(), player: p });
      persist();
      return text("Player sold");
    }
    if (path === "/api/squads/lineup") {
      const ids: number[] = body.startingPlayerIds;
      const problem = startingXIProblem(ids.map((id) => player(id)!.positionId));
      if (problem) return text(problem, 400);
      me.players.forEach((x) => {
        x.starting = ids.includes(x.id);
        x.captain = x.starting && (body.captainId == null ? x.captain : x.id === body.captainId);
      });
      persist();
      return text("Lineup updated successfully");
    }
    if (path === "/api/matches") {
      const other = s.squads.find((q) => q.id === body.opponentSquadId);
      if (!other || !ready(me) || !ready(other)) return text("Both squads need a valid starting XI", 400);
      const [home, away] = other.difficulty === null && body.home !== false ? [me, other] : [other, me];
      const match = simulate(s, home, away, { by: MY_ID, at: new Date(), prices: false }, Math.random);
      persist();
      return json(match);
    }
    return text("Not available in the demo", 400);
  }

  if (path === "/api/players") return json(s.players);
  if (path === "/api/players/form") return json(s.players.map((p) => formOf(p.id, recentWeeks(s, p))));
  if (path === "/api/players/gameweeks") return json((url.searchParams.get("ids") ?? "").split(",").flatMap((id) => recentWeeks(s, player(Number(id))!)));
  if (path === "/api/seasons") return json(seasonsInfo(s));
  if (path === "/api/fixtures/next-gameweek" && s.gameweek > LAST_GAMEWEEK) return text("The season is over", 404);
  if (path === "/api/fixtures/next-gameweek") return json({ gameweek: s.gameweek, kickoff: dates(s, s.gameweek).deadline } satisfies NextGameweek);
  if (path === "/api/players/price-movements") return json(Object.entries(s.movements).filter(([, d]) => d !== 0).map(([id, delta]) => ({ playerId: Number(id), delta })));
  const summary = (q: DemoSquad): SquadSummary => {
    const r = ready(q) ? ratings(q.players.filter((p) => p.starting).map((p) => player(p.id)!), captainOf(q)) : { attack: 0, defence: 0 };
    return { id: q.id, username: q.username, colours: sideOf(s, q), ai: q.difficulty !== null, inLeagues: q.inLeagues, difficulty: q.difficulty, playerCount: q.players.length, readyToPlay: ready(q), attackRating: r.attack, defenseRating: r.defence };
  };
  if (path === "/api/squads") return json(s.squads.map(summary));
  const squadId = path.match(/^\/api\/squads\/(\d+)$/);
  if (squadId) {
    const q = s.squads.find((x) => x.id === Number(squadId[1]));
    return q ? json({ summary: summary(q), players: q.players.map((x) => ({ player: player(x.id), starting: x.starting, captain: x.captain })) }) : text("Squad not found", 404);
  }
  if (path === "/api/squads/me") return json({ squad: { id: me.id, budgetRemaining: me.budget, createdAt: s.matches[0].playedAt }, players: me.players.map((x) => ({ id: x.id, player: player(x.id), purchasePrice: x.bought, starting: x.starting, captain: x.captain })) });
  if (path === "/api/transfers") return json(s.transactions);
  if (path === "/api/matches/me") return json(s.matches.filter((m) => m.homeSquad.id === MY_ID || m.awaySquad.id === MY_ID).sort((a, b) => b.playedAt.localeCompare(a.playedAt)).slice(0, 20));
  if (path === "/api/league") {
    const over = s.gameweek > LAST_GAMEWEEK;
    const rows = standings(s, colourPlaces(s), colourFixtures(s));
    const champion = over ? championOf(rows).squadId : null;
    return json({
      season: { number: SEASON, firstGameweek: FIRST_GAMEWEEK, lastGameweek: LAST_GAMEWEEK, startsAt: over ? null : dates(s, FIRST_GAMEWEEK).deadline, finished: over },
      colours: s.colours, division: 1, joined: true,
      table: rows,
      fixtures: mine().filter((f) => !f.league && !f.playOff).map((f) => fixtureInfo(s, f)),
      clubForm: clubForm(s, me),
      championSquadId: champion,
      movement: { up: [], down: [] },
      previous: over ? { season: SEASON, colours: s.colours, division: 1, position: rows.findIndex((r) => r.squadId === MY_ID) + 1, places: PLACES, champion: champion === MY_ID }
        : { season: 1, colours: s.colours, division: 1, position: 4, places: PLACES, champion: false },
    } satisfies League);
  }
  const fixtureId = path.match(/^\/api\/league\/fixtures\/(\d+)$/);
  if (fixtureId) {
    const f = mine().find((x) => x.id === Number(fixtureId[1]));
    if (!f) return text("Fixture not found", 404);
    const side = (id: number): PreviewSide => {
      const q = s.squads.find((x) => x.id === id)!;
      // an evening's lineups are only kept with the match itself
      const lineup = f.locked && !f.kickoff ? s.lineups[id] : startersOf(q);
      const form = f.type === "SEASON" ? clubForm(s, q, f.league) : {};
      const points = (p: Player) => (f.locked ? week(p, f.gameweek).points : 0);
      const strength = f.type === "GAMEWEEK" && !f.locked ? { attack: 0, defence: 0 } : leagueStrength(s, q, lineup, f.type, f.gameweek, f.league);
      return { squadId: id, username: q.username, ai: q.difficulty !== null, attack: strength.attack, defense: strength.defence,
        xi: lineup.map((l) => ({ player: player(l.id)!, captain: l.captain, number: f.type === "SEASON" ? seasonNumber(player(l.id)!) : points(player(l.id)!), clubForm: form[l.id] ?? 0 })) };
    };
    return json({ fixture: fixtureInfo(s, f), home: side(f.home), away: side(f.away) } satisfies FixturePreview);
  }
  if (path === "/api/matches/vs-ai/benchmark") {
    const runs = Math.min(500, Math.max(1, Number(url.searchParams.get("runs")) || 50));
    const scratch: State = { ...s, players: s.players, matches: [], events: {}, performances: {}, movements: {} };
    const tally = { userWins: 0, draws: 0, aiWins: 0 };
    const ai = s.squads.find((q) => q.difficulty && q.id === Number(url.searchParams.get("aiSquadId")));
    if (!ai) return text("Choose an AI manager to test against", 400);
    for (let i = 0; i < runs; i++) {
      const m = simulate(scratch, ai, me, { by: MY_ID, at: new Date(), prices: false }, Math.random);
      tally[m.homeScore > m.awayScore ? "aiWins" : m.homeScore < m.awayScore ? "userWins" : "draws"]++;
    }
    return json({ runs, ...tally, aiWinRate: tally.aiWins / runs });
  }
  const performances = path.match(/^\/api\/matches\/(\d+)\/performances$/);
  if (performances) return json((s.performances[Number(performances[1])] ?? []).map(({ id, ...p }) => ({ ...p, player: player(id) })));
  const versus = path.match(/^\/api\/matches\/head-to-head\/(\d+)$/);
  if (versus) {
    const them = Number(versus[1]);
    const record: HeadToHead = { won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, form: "" };
    for (const m of s.matches) {
      const home = m.homeSquad.id === MY_ID && m.awaySquad.id === them;
      if (!home && !(m.awaySquad.id === MY_ID && m.homeSquad.id === them)) continue;
      const [gf, ga] = home ? [m.homeScore, m.awayScore] : [m.awayScore, m.homeScore];
      record.goalsFor += gf;
      record.goalsAgainst += ga;
      if (gf > ga) { record.won++; record.form += "W"; } else if (gf === ga) { record.drawn++; record.form += "D"; } else { record.lost++; record.form += "L"; }
    }
    return json({ ...record, form: record.form.slice(-5) });
  }
  const events = path.match(/^\/api\/matches\/(\d+)\/events$/);
  if (events) return s.events[Number(events[1])] ? json(s.events[Number(events[1])]) : text("Match not found", 404);
  return text("Not found", 404);
}
