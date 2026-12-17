/**
 * The demo club: an in-browser stand-in for the backend, used only with DEMO_TOKEN. It answers the
 * same paths with the same shapes, and its match engine and AI squads are simplified copies of
 * MatchService and AiSquadBuilder. Players are invented; only club names are real.
 */
import { formOf } from "@/lib/form";
import { SQUAD_LIMITS, startingXIProblem } from "@/lib/positions";
import { LeagueRow, NextGameweek } from "@/types/league";
import { HeadToHead, Match, MatchEvent, Performance } from "@/types/match";
import { Player, PlayerGameweek } from "@/types/player";
import { Colours, COLOUR_KEYS } from "@/lib/colours";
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
const MY_ID = 1;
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

interface DemoSquad { id: number; username: string; difficulty: AiLevel | null; budget: number; players: { id: number; bought: number; starting: boolean; captain: boolean }[] }
interface State {
  colours: Colours;
  players: Player[];
  squads: DemoSquad[];
  matches: Match[];
  events: Record<number, MatchEvent[]>;
  performances: Record<number, (Omit<Performance, "player"> & { id: number })[]>;
  movements: Record<number, number>;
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
const ratings = (xi: Player[], captain?: number) => {
  // as in MatchService: a captain's goals and assists, or clean sheets, count a quarter more
  const value = (p: Player) => score(p) + (p.id === captain ? 0.25 * (p.positionId >= 3 ? score(p) : p.cleanSheets) : 0);
  return { attack: mean(xi.filter((p) => p.positionId >= 3).map(value)), defence: mean(xi.filter((p) => p.positionId < 3).map(value)) };
};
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
  return { id, username, difficulty, budget: tenth(100 - squad.cost), players: squad.chosen.map((p, i) => ({ id: p.id, bought: p.nowCost, starting: i < 11, captain: p === star })) };
}

function simulate(s: State, home: DemoSquad, away: DemoSquad, opts: { league: boolean; by: number; at: Date; prices: boolean }, rand: () => number): Match {
  const get = (id: number) => s.players.find((p) => p.id === id)!;
  const xi = (q: DemoSquad) => q.players.filter((p) => p.starting).map((p) => get(p.id));
  const goals = (attack: number, defence: number) => {
    const expected = Math.min(4, Math.max(0.2, (1.3 * (Math.max(attack, 0) + 1)) / (Math.max(defence, 0) + 1)));
    let n = -1;
    for (let product = 1; product > Math.exp(-expected); n++) product *= rand();
    return n;
  };
  const h = ratings(xi(home), captainOf(home));
  const a = ratings(xi(away), captainOf(away));
  // the AI always hosts, and presses a weak defence or sits back against a weak attack
  const tactic = AIS.find(([level]) => level === home.difficulty)?.[3] ?? 1;
  if (a.defence < a.attack) h.attack *= tactic;
  else h.defence *= tactic;
  const match: Match = {
    id: s.nextId++,
    homeScore: goals(h.attack, a.defence),
    awayScore: goals(a.attack, h.defence),
    playedAt: opts.at.toISOString(),
    pricesUpdated: opts.prices,
    homeSquad: { id: home.id, user: { id: home.id, username: home.username } },
    awaySquad: { id: away.id, user: { id: away.id, username: away.username } },
    league: opts.league,
    initiatedBySquadId: opts.by,
  };
  const events: MatchEvent[] = [];
  const priceChanges = new Map<number, number>();
  const minute = () => Math.floor(rand() * 90) + 1;
  for (const [squad, count, homeSide] of [[home, match.homeScore, true], [away, match.awayScore, false]] as const) {
    const team = xi(squad);
    const front = team.filter((p) => p.positionId >= 3);
    for (let i = 0; i < count; i++) {
      const p = front[Math.floor(rand() * front.length)];
      const others = front.filter((x) => x !== p);
      const creator = rand() < 0.75 ? others[Math.floor(rand() * others.length)] : null;
      events.push({ id: s.nextId++, minute: minute(), eventType: "GOAL", player: { id: p.id, name: p.name }, homeSide, assistPlayer: creator && { id: creator.id, name: creator.name } });
    }
    for (const p of team) if (rand() < 0.06) events.push({ id: s.nextId++, minute: minute(), eventType: "YELLOW_CARD", player: { id: p.id, name: p.name }, homeSide });
    if (opts.prices) {
      for (const p of team) {
        const scored = events.some((e) => e.eventType === "GOAL" && e.player.id === p.id);
        const delta = tenth((p.totalPoints > 62 ? 0.1 : p.totalPoints < 34 ? -0.1 : 0) + (scored ? 0.1 : 0));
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
      return { id: p.id, homeSide, captain: p.id === captainOf(squad), rating: tenth(Math.min(10, Math.max(3, rating))), goals: made, assists, priceChange: priceChanges.get(p.id) ?? 0 };
    })).sort((x, y) => y.rating - x.rating || y.goals - x.goals || y.assists - x.assists);
  s.matches.push(match);
  return match;
}

function create(): State {
  const rand = rng(2026);
  const players = makePlayers(rand);
  const squads = [
    makeSquad(MY_ID, "demo_manager", null, 0.72, players, rand, 2),
    ...RIVALS.map((r, i) => makeSquad(i + 2, r, null, 0.5 + rand() * 0.35, players, rand, 3)),
    ...AIS.map(([level, name, quality], i) => makeSquad(90 + i, name, level, quality, players, rand)),
  ];
  const s: State = { colours: "TEMPO", players, squads, matches: [], events: {}, performances: {}, movements: {}, transactions: [], nextId: 1 };
  const humans = squads.filter((q) => !q.difficulty);
  const pairs = humans.flatMap((h) => humans.filter((a) => a !== h).map((a) => [h, a] as const)).sort(() => rand() - 0.5);
  const now = Date.now();
  const played = pairs.slice(0, 36);
  played.forEach(([h, a], i) => {
    const hoursAgo = i === played.length - 1 ? 2 : (played.length - i) * 5 + 20;
    simulate(s, h, a, { league: true, by: i % 2 ? a.id : h.id, at: new Date(now - hoursAgo * 3600e3), prices: i % 4 === 0 }, rand);
  });
  // something happened while you were away: a rival played their home fixture against you
  const challenger = humans.find((q) => q.id !== MY_ID && !s.matches.some((m) => m.homeSquad.id === q.id && m.awaySquad.id === MY_ID));
  if (challenger) simulate(s, challenger, humans[0], { league: true, by: challenger.id, at: new Date(now - 35 * 60e3), prices: false }, rand);
  s.transactions = squads[0].players.map((p, i) => ({ id: s.nextId++, type: "BUY", price: p.bought, timestamp: new Date(now - (300 - i) * 3600e3).toISOString(), player: players.find((x) => x.id === p.id)! }));
  return s;
}

const KEY = "demo-club-v4";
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
  const rows = s.squads.filter((q) => !q.difficulty).map((q) => {
    const row: LeagueRow = { squadId: q.id, username: q.username, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, points: 0, form: "", previousPosition: 0 };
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
  });
  return rows.sort((a, b) => b.points - a.points || b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst) || b.goalsFor - a.goalsFor || a.username.localeCompare(b.username));
}

/** Five invented gameweeks for a player, in keeping with his season: better players score more, and most have one quiet week. */
function gameweeks(p: Player): PlayerGameweek[] {
  const rand = rng(p.id * 97);
  return [11, 12, 13, 14, 15].map((gameweek) => {
    const minutes = rand() < 0.12 ? 0 : 90 - Math.floor(rand() * 3) * 10;
    const goals = minutes && p.positionId >= 3 && rand() < p.goalsScored / 20 ? 1 : 0;
    const assists = minutes && rand() < p.assists / 20 ? 1 : 0;
    return { playerId: p.id, gameweek, minutes, goals, assists, points: minutes ? 2 + goals * 5 + assists * 3 + Math.round(rand() * (p.totalPoints / 25)) : 0 };
  });
}
function nextGameweek(): NextGameweek {
  const kickoff = new Date();
  kickoff.setDate(kickoff.getDate() + ((6 - kickoff.getDay() + 7) % 7 || 7));
  kickoff.setHours(12, 30, 0, 0);
  return { gameweek: 16, kickoff: kickoff.toISOString() };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
/** The visitor's own choice, and an even spread for everyone else. */
const sideOf = (s: State, q: DemoSquad): Colours | null => (q.id === MY_ID ? s.colours : q.difficulty ? null : COLOUR_KEYS[q.id % 3]);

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
  const pricesLeft = () => !s.matches.some((m) => m.pricesUpdated && m.initiatedBySquadId === MY_ID && new Date(m.playedAt) >= startOfDay);

  if (path === "/api/account") return json({ username: me.username, colours: s.colours });
  if (path === "/api/account/colours") {
    s.colours = body.colours;
    persist();
    return json({ username: me.username, colours: s.colours });
  }
  if (init.method === "POST" || init.method === "PATCH") {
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
      const ai = other.difficulty !== null;
      if (ai && body.league) return text("League matches are only played against other managers", 400);
      const atHome = !ai && body.home !== false;
      const [home, away] = atHome ? [me, other] : [other, me];
      if (body.league && s.matches.some((m) => m.league && m.homeSquad.id === home.id && m.awaySquad.id === away.id)) return text("This league match has already been played", 400);
      const match = simulate(s, home, away, { league: Boolean(body.league), by: MY_ID, at: new Date(), prices: !ai && pricesLeft() }, Math.random);
      persist();
      return json(match);
    }
    return text("Not available in the demo", 400);
  }

  if (path === "/api/players") return json(s.players);
  if (path === "/api/players/form") return json(s.players.map((p) => formOf(p.id, gameweeks(p))));
  if (path === "/api/players/gameweeks") return json((url.searchParams.get("ids") ?? "").split(",").flatMap((id) => gameweeks(player(Number(id))!)));
  if (path === "/api/fixtures/next-gameweek") return json(nextGameweek());
  if (path === "/api/players/price-movements") return json(Object.entries(s.movements).filter(([, d]) => d !== 0).map(([id, delta]) => ({ playerId: Number(id), delta })));
  const summary = (q: DemoSquad): SquadSummary => {
    const r = ready(q) ? ratings(q.players.filter((p) => p.starting).map((p) => player(p.id)!), captainOf(q)) : { attack: 0, defence: 0 };
    return { id: q.id, username: q.username, colours: sideOf(s, q), ai: q.difficulty !== null, difficulty: q.difficulty, playerCount: q.players.length, readyToPlay: ready(q), attackRating: r.attack, defenseRating: r.defence };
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
  if (path === "/api/league/table") {
    const before = table(s, startOfDay).map((r) => r.squadId);
    return json(table(s).map((r) => ({ ...r, previousPosition: before.indexOf(r.squadId) + 1 })));
  }
  if (path === "/api/league/fixtures") {
    return json(s.squads.filter((q) => q.id !== MY_ID && !q.difficulty).flatMap((q) => [true, false].map((home) => ({
      opponentSquadId: q.id, opponentUsername: q.username, opponentReady: ready(q), home,
      match: s.matches.find((m) => m.league && m.homeSquad.id === (home ? MY_ID : q.id) && m.awaySquad.id === (home ? q.id : MY_ID)) ?? null,
    }))));
  }
  if (path === "/api/matches/vs-ai/benchmark") {
    const runs = Math.min(500, Math.max(1, Number(url.searchParams.get("runs")) || 50));
    const scratch: State = { ...s, players: s.players, matches: [], events: {}, performances: {}, movements: {} };
    const tally = { userWins: 0, draws: 0, aiWins: 0 };
    const ai = s.squads.find((q) => q.difficulty && q.id === Number(url.searchParams.get("aiSquadId")));
    if (!ai) return text("Choose an AI manager to test against", 400);
    for (let i = 0; i < runs; i++) {
      const m = simulate(scratch, ai, me, { league: false, by: MY_ID, at: new Date(), prices: false }, Math.random);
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
