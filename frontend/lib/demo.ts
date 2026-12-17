/**
 * The demo club: an in-browser stand-in for the backend, used only with DEMO_TOKEN. It answers the
 * same paths with the same shapes, and its match engine and AI squads are simplified copies of
 * MatchService, SeasonService and AiSquadBuilder. Players are invented; only club names are real. Time stands
 * still here: POST /api/demo/skip plays the league matches that are due next.
 */
import { formOf } from "@/lib/form";
import { byStanding } from "@/lib/league";
import { PLAN_EFFECT, worth } from "@/lib/matchTypes";
import { SQUAD_LIMITS, bestXI, startingXIProblem } from "@/lib/positions";
import { pointsStrength, seasonNumber, seasonStrength } from "@/lib/ratings";
import { FixturePreview, League, LeagueFixture, LeagueRow, NextGameweek, PreviewSide } from "@/types/league";
import { HeadToHead, Match, MatchEvent, MatchType, Performance, Plan } from "@/types/match";
import { Player, PlayerGameweek } from "@/types/player";
import { Colours } from "@/lib/colours";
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
const FIRST_GAMEWEEK = 11;
const LAST_GAMEWEEK = 29;
const START_AT = 16; // the gameweek the demo opens on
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
interface DemoFixture { id: number; gameweek: number; type: MatchType; home: number; away: number; homePlan: Plan; awayPlan: Plan; locked: boolean; matchId: number | null }
type Lineup = { id: number; captain: boolean }[];
interface State {
  colours: Colours;
  /** the first gameweek with matches still to play */
  gameweek: number;
  /** the first Saturday, when gameweek START_AT begins */
  startsAt: string;
  fixtures: DemoFixture[];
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

interface Setup { by: number | null; at: Date; prices: boolean; league?: { type: MatchType; gameweek: number; plans: [Plan, Plan]; lineups: [Lineup, Lineup] } }

/** One side of a league match: what it is judged on, before any game plan. */
function leagueStrength(s: State, squad: DemoSquad, lineup: Lineup, type: MatchType, gameweek: number) {
  const xi = lineup.map((l) => s.players.find((p) => p.id === l.id)!);
  const captain = lineup.find((l) => l.captain)?.id;
  return type === "SEASON" ? seasonStrength(xi, captain, clubForm(s, squad)) : pointsStrength(xi, captain, (id) => week(xi.find((p) => p.id === id)!, gameweek).points);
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
    const before = leagueStrength(s, q, lineup(q), league.type, league.gameweek);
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
  const form = league?.type === "SEASON" ? { ...clubForm(s, home), ...clubForm(s, away) } : {};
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
      const weight = (x: Player) => (league?.type === "GAMEWEEK" ? Math.max(0, week(x, league.gameweek).points) ** 2 + 0.01 : 1);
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
      const points = league?.type === "GAMEWEEK" ? week(p, league.gameweek).points : null;
      return { id: p.id, homeSide, captain: p.id === captain(squad), rating: tenth(Math.min(10, Math.max(3, points === null ? rating : 5.2 + points * 0.4))), goals: made, assists,
        priceChange: priceChanges.get(p.id) ?? 0, gameweekPoints: points, clubForm: league?.type === "SEASON" ? form[p.id] ?? 0 : null };
    })).sort((x, y) => y.rating - x.rating || y.goals - x.goals || y.assists - x.assists);
  s.matches.push(match);
  return match;
}

/** As in LeagueRatings: up to 10% for how a player's last four league matches for this manager went. AI managers have none. */
function clubForm(s: State, squad: DemoSquad): Record<number, number> {
  if (squad.difficulty) return {};
  const ratings = new Map<number, number[]>();
  for (const m of [...s.matches].reverse()) {
    if (!m.type || (m.homeSquad.id !== squad.id && m.awaySquad.id !== squad.id)) continue;
    for (const p of s.performances[m.id]) {
      if (p.homeSide !== (m.homeSquad.id === squad.id)) continue;
      const his = ratings.get(p.id) ?? [];
      if (his.length < 4) ratings.set(p.id, [...his, p.rating]);
    }
  }
  return Object.fromEntries([...ratings].map(([id, his]) => [id, Math.round(Math.min(0.1, Math.max(-0.1, (mean(his) - 6.5) * 0.08)) * 1000) / 1000]));
}

/** The same fixture list as FixtureList on the backend. */
function round(n: number): [home: number, away: number][] {
  const half = PLACES - 1;
  const turn = n % half;
  return Array.from({ length: PLACES / 2 }, (_, i) => {
    const one = (turn + i) % half;
    const other = i === 0 ? half : (turn + half - i) % half;
    return (i === 0 ? turn % 2 === 0 : i % 2 === 0) !== n >= half ? [one, other] : [other, one];
  });
}

/** Locks the current gameweek and plays its Season Matches or, if that's done, its Gameweek Matches. */
function advance(s: State, at: Date, prices: boolean, rand: () => number) {
  const squad = (id: number) => s.squads.find((q) => q.id === id)!;
  const pair = s.fixtures.filter((f) => f.gameweek === s.gameweek);
  const type: MatchType = pair.some((f) => !f.locked) ? "SEASON" : "GAMEWEEK";
  if (type === "SEASON") {
    for (const q of s.squads) {
      const positions = startersOf(q).map((p) => s.players.find((x) => x.id === p.id)!.positionId);
      // a lineup nobody fixed in time is picked by the game
      s.lineups[q.id] = startingXIProblem(positions) === null ? startersOf(q) : bestXI(q.players.map((p) => s.players.find((x) => x.id === p.id)!)).map((p) => ({ id: p.id, captain: false }));
    }
    for (const f of pair) {
      f.locked = true;
      const guess = (): Plan => (["ATTACK", "BALANCED", "DEFEND"] as const)[Math.floor(rand() * 3)];
      if (f.home !== MY_ID) f.homePlan = guess();
      if (f.away !== MY_ID) f.awayPlan = guess();
    }
  }
  s.moved = {};
  for (const f of pair.filter((x) => x.type === type)) {
    const [home, away] = [squad(f.home), squad(f.away)];
    f.matchId = simulate(s, home, away, { by: null, at, prices: prices && !(home.difficulty && away.difficulty),
      league: { type, gameweek: f.gameweek, plans: [f.homePlan, f.awayPlan], lineups: [s.lineups[home.id], s.lineups[away.id]] } }, rand).id;
  }
  if (type === "GAMEWEEK") s.gameweek++;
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
  ];
  const now = Date.now();
  const saturday = new Date(now);
  saturday.setDate(saturday.getDate() + ((6 - saturday.getDay() + 7) % 7 || 7));
  saturday.setHours(12, 30, 0, 0);
  const s: State = { colours: "TEMPO", gameweek: FIRST_GAMEWEEK, startsAt: saturday.toISOString(), fixtures: [], lineups: {}, players, squads, matches: [], events: {}, performances: {}, movements: {}, moved: {}, transactions: [], nextId: 1 };
  const places = squads.slice(0, PLACES).map((q) => q.id).sort(() => rand() - 0.5);
  for (let n = 0; n < 2 * (PLACES - 1); n++) {
    for (const [home, away] of round(n)) {
      s.fixtures.push({ id: s.nextId++, gameweek: FIRST_GAMEWEEK + Math.floor(n / 2), type: n % 2 ? "GAMEWEEK" : "SEASON", home: places[home], away: places[away], homePlan: "BALANCED", awayPlan: "BALANCED", locked: false, matchId: null });
    }
  }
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

const KEY = "demo-club-v5";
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

function table(s: State, until?: Date): LeagueRow[] {
  return s.squads.slice(0, PLACES).map((q) => {
    const row: LeagueRow = { squadId: q.id, username: q.username, ai: q.difficulty !== null, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, points: 0, form: "", previousPosition: 0 };
    for (const m of s.matches) {
      if (!m.league || (until && new Date(m.playedAt) >= until)) continue;
      if (m.homeSquad.id !== q.id && m.awaySquad.id !== q.id) continue;
      const home = m.homeSquad.id === q.id;
      const gf = home ? m.homeScore : m.awayScore;
      const ga = home ? m.awayScore : m.homeScore;
      row.played++; row.goalsFor += gf; row.goalsAgainst += ga;
      if (gf > ga) { row.won++; row.points += 3; row.form += "W"; }
      else if (gf === ga) { row.drawn++; row.points++; row.form += "D"; }
      else { row.lost++; row.form += "L"; }
    }
    row.form = row.form.slice(-5);
    return row;
  }).sort(byStanding);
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
    ...dates(s, f.gameweek), locked: f.locked, plan: home ? f.homePlan : f.awayPlan, match: s.matches.find((m) => m.id === f.matchId) ?? null };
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
const sideOf = (s: State, q: DemoSquad): Colours | null => (q.difficulty && !q.inLeagues ? null : s.colours);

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
  const startOfDay = new Date(new Date().toDateString());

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
  if (init.method === "POST" || init.method === "PATCH") {
    if (path === "/api/demo/skip") {
      if (s.gameweek <= LAST_GAMEWEEK) advance(s, new Date(), true, Math.random);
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
    const before = table(s, startOfDay).map((r) => r.squadId);
    return json({
      season: { number: 1, firstGameweek: FIRST_GAMEWEEK, lastGameweek: LAST_GAMEWEEK, startsAt: dates(s, FIRST_GAMEWEEK).deadline },
      colours: s.colours, division: 1, joined: true,
      table: table(s).map((r) => ({ ...r, previousPosition: before.indexOf(r.squadId) + 1 })),
      fixtures: mine().map((f) => fixtureInfo(s, f)),
      clubForm: clubForm(s, me),
    } satisfies League);
  }
  const fixtureId = path.match(/^\/api\/league\/fixtures\/(\d+)$/);
  if (fixtureId) {
    const f = mine().find((x) => x.id === Number(fixtureId[1]));
    if (!f) return text("Fixture not found", 404);
    const side = (id: number): PreviewSide => {
      const q = s.squads.find((x) => x.id === id)!;
      const lineup = f.locked ? s.lineups[id] : startersOf(q);
      const form = f.type === "SEASON" ? clubForm(s, q) : {};
      const points = (p: Player) => (f.locked ? week(p, f.gameweek).points : 0);
      const strength = f.type === "GAMEWEEK" && !f.locked ? { attack: 0, defence: 0 } : leagueStrength(s, q, lineup, f.type, f.gameweek);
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
