/**
 * The demo club: an in-browser stand-in for the backend, used only with DEMO_TOKEN. It answers the
 * same paths with the same shapes, including the league endpoints the backend doesn't have yet, so
 * it doubles as their spec. Players are invented; only club names are real.
 */
import { bestXI, SQUAD_LIMITS, startingXIProblem } from "@/lib/positions";
import { LeagueRow } from "@/types/league";
import { Match, MatchEvent } from "@/types/match";
import { Player } from "@/types/player";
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
const AI_ID = 99;

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const tenth = (n: number) => Math.round(n * 10) / 10;

interface DemoSquad { id: number; username: string; ai: boolean; budget: number; players: { id: number; bought: number; starting: boolean }[] }
interface State {
  players: Player[];
  squads: DemoSquad[];
  matches: Match[];
  events: Record<number, MatchEvent[]>;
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

function makeSquad(id: number, username: string, ai: boolean, players: Player[], rand: () => number): DemoSquad {
  for (;;) {
    const chosen: Player[] = [];
    const pool = [...players].sort(() => rand() - 0.5);
    for (const pos of [4, 3, 2, 1]) {
      for (const p of pool) {
        if (p.positionId !== pos || chosen.filter((c) => c.positionId === pos).length >= SQUAD_LIMITS[pos]) continue;
        if (chosen.filter((c) => c.team.id === p.team.id).length < 3) chosen.push(p);
      }
    }
    const cost = chosen.reduce((s, p) => s + p.nowCost, 0);
    if (cost > 99.5 || cost < 90) continue;
    // the shirts show surnames, so a squad with two of the same would be confusing; and a mix of clubs looks better
    if (new Set(chosen.map((p) => p.name.split(" ")[1])).size < 15 || new Set(chosen.map((p) => p.team.id)).size < 12) continue;
    const xi = new Set(bestXI(chosen).map((p) => p.id));
    return { id, username, ai, budget: tenth(100 - cost), players: chosen.map((p) => ({ id: p.id, bought: p.nowCost, starting: xi.has(p.id) })) };
  }
}

function simulate(s: State, home: DemoSquad, away: DemoSquad, opts: { league: boolean; by: number; at: Date; prices: boolean }, rand: () => number): Match {
  const get = (id: number) => s.players.find((p) => p.id === id)!;
  const xi = (q: DemoSquad) => q.players.filter((p) => p.starting).map((p) => get(p.id));
  const strength = (q: DemoSquad) => xi(q).reduce((n, p) => n + p.totalPoints, 0);
  const goals = (lambda: number) => {
    let n = -1;
    for (let product = 1; product > Math.exp(-lambda); n++) product *= rand();
    return n;
  };
  const ratio = (strength(home) / strength(away)) ** 1.6;
  const match: Match = {
    id: s.nextId++,
    homeScore: goals(1.5 * ratio),
    awayScore: goals(1.25 / ratio),
    playedAt: opts.at.toISOString(),
    pricesUpdated: opts.prices,
    homeSquad: { id: home.id, user: { id: home.id, username: home.username } },
    awaySquad: { id: away.id, user: { id: away.id, username: away.username } },
    league: opts.league,
    initiatedBySquadId: opts.by,
  };
  const events: MatchEvent[] = [];
  const minute = () => Math.floor(rand() * 90) + 1;
  for (const [squad, count, homeSide] of [[home, match.homeScore, true], [away, match.awayScore, false]] as const) {
    const team = xi(squad);
    const front = team.filter((p) => p.positionId >= 3);
    for (let i = 0; i < count; i++) {
      const p = front[Math.floor(rand() * front.length)];
      events.push({ id: s.nextId++, minute: minute(), eventType: "GOAL", player: { id: p.id, name: p.name }, homeSide });
    }
    for (const p of team) if (rand() < 0.06) events.push({ id: s.nextId++, minute: minute(), eventType: "YELLOW_CARD", player: { id: p.id, name: p.name }, homeSide });
    if (opts.prices) {
      for (const p of team) {
        const scored = events.some((e) => e.eventType === "GOAL" && e.player.id === p.id);
        const delta = tenth((p.totalPoints > 62 ? 0.1 : p.totalPoints < 34 ? -0.1 : 0) + (scored ? 0.1 : 0));
        p.nowCost = tenth(p.nowCost + delta);
        s.movements[p.id] = tenth((s.movements[p.id] ?? 0) + delta);
      }
    }
  }
  s.events[match.id] = events;
  s.matches.push(match);
  return match;
}

function create(): State {
  const rand = rng(2026);
  const players = makePlayers(rand);
  const squads = [makeSquad(MY_ID, "demo_manager", false, players, rand), ...RIVALS.map((r, i) => makeSquad(i + 2, r, false, players, rand)), makeSquad(AI_ID, "ai_manager", true, players, rand)];
  const s: State = { players, squads, matches: [], events: {}, movements: {}, transactions: [], nextId: 1 };
  const humans = squads.filter((q) => !q.ai);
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

const KEY = "demo-club-v1";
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
  const rows = s.squads.filter((q) => !q.ai).map((q) => {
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

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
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
      me.players.push({ id: p.id, bought: p.nowCost, starting: false });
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
      me.players.forEach((x) => (x.starting = ids.includes(x.id)));
      persist();
      return text("Lineup updated successfully");
    }
    if (path === "/api/matches" || path === "/api/matches/vs-ai") {
      const ai = path.endsWith("vs-ai");
      const other = s.squads.find((q) => q.id === (ai ? AI_ID : body.opponentSquadId));
      if (!other || !ready(me) || !ready(other)) return text("Both squads need a valid starting XI", 400);
      const atHome = !ai && body.home !== false;
      const [home, away] = atHome ? [me, other] : [other, me];
      if (body.league && s.matches.some((m) => m.league && m.homeSquad.id === home.id && m.awaySquad.id === away.id)) return text("You've already played this league fixture", 400);
      const match = simulate(s, home, away, { league: Boolean(body.league), by: MY_ID, at: new Date(), prices: pricesLeft() }, Math.random);
      persist();
      return json(match);
    }
    return text("Not available in the demo", 400);
  }

  if (path === "/api/players") return json(s.players);
  if (path === "/api/players/price-movements") return json(Object.entries(s.movements).filter(([, d]) => d !== 0).map(([id, delta]) => ({ playerId: Number(id), delta })));
  if (path === "/api/squads") return json(s.squads.map((q) => ({ id: q.id, username: q.username, ai: q.ai, playerCount: q.players.length, readyToPlay: ready(q) })));
  if (path === "/api/squads/me") return json({ squad: { id: me.id, budgetRemaining: me.budget, createdAt: s.matches[0].playedAt }, players: me.players.map((x) => ({ id: x.id, player: player(x.id), purchasePrice: x.bought, starting: x.starting })) });
  if (path === "/api/transfers") return json(s.transactions);
  if (path === "/api/matches/me") return json(s.matches.filter((m) => m.homeSquad.id === MY_ID || m.awaySquad.id === MY_ID).sort((a, b) => b.playedAt.localeCompare(a.playedAt)).slice(0, 20));
  if (path === "/api/league/table") {
    const before = table(s, startOfDay).map((r) => r.squadId);
    return json(table(s).map((r) => ({ ...r, previousPosition: before.indexOf(r.squadId) + 1 })));
  }
  if (path === "/api/league/fixtures") {
    return json(s.squads.filter((q) => q.id !== MY_ID && !q.ai).flatMap((q) => [true, false].map((home) => ({
      opponentSquadId: q.id, opponentUsername: q.username, opponentReady: ready(q), home,
      match: s.matches.find((m) => m.league && m.homeSquad.id === (home ? MY_ID : q.id) && m.awaySquad.id === (home ? q.id : MY_ID)) ?? null,
    }))));
  }
  if (path === "/api/matches/vs-ai/benchmark") {
    const runs = Math.min(500, Math.max(1, Number(url.searchParams.get("runs")) || 50));
    const scratch: State = { ...s, players: s.players, matches: [], events: {}, movements: {} };
    const tally = { userWins: 0, draws: 0, aiWins: 0 };
    const ai = s.squads.find((q) => q.ai)!;
    for (let i = 0; i < runs; i++) {
      const m = simulate(scratch, ai, me, { league: false, by: MY_ID, at: new Date(), prices: false }, Math.random);
      tally[m.homeScore > m.awayScore ? "aiWins" : m.homeScore < m.awayScore ? "userWins" : "draws"]++;
    }
    return json({ runs, ...tally, aiWinRate: tally.aiWins / runs });
  }
  const events = path.match(/^\/api\/matches\/(\d+)\/events$/);
  if (events) return s.events[Number(events[1])] ? json(s.events[Number(events[1])]) : text("Match not found", 404);
  return text("Not found", 404);
}
