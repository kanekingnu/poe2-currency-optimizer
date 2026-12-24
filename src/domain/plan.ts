import { goldPerUnit } from "./gold.ts";
import type { League, Loop } from "./market.ts";
import { HUBS } from "./routes.ts";
import { priceInDivine } from "./value.ts";

/** 1 回に交換するのは、そのペアの 1 時間の取引の 1 割まで。多いと相場を動かしてしまう。 */
const MARKET_SHARE = 0.1;
export const MAX_LAPS = 50;

export type Trade = { from: number; to: number; give: number; get: number };
export type Plan = {
  loop: Loop;
  /** 主要な通貨から始まるように回した道順 */
  path: number[];
  laps: number;
  trades: number;
  gold: number;
  /** 終わったときの、周回に使った資産（Divine Orb 換算） */
  value: number;
  /** 最初の両替と 1 周目 */
  first: Trade[];
};

/** 持っている通貨の合計（Divine Orb 換算）。値段のわからない通貨は unknown に入れる。 */
export function totalValue(league: League, holdings: Map<number, number>): { total: number; unknown: number[] } {
  let total = 0;
  const unknown: number[] = [];
  for (const [id, count] of holdings) {
    const price = priceInDivine(league, id);
    if (price === null) unknown.push(id);
    else total += price * count;
  }
  return { total, unknown };
}

/**
 * 目標に届く周回を、交換回数の少ない順に返す。
 *
 * 元手は主要な 3 通貨だけ。ほかの持ち物は合計には数えるが、売らない。
 * 通貨は 1 個単位でしか交換できないので、端数は渡さずに手元に残す。元手が少ないと
 * これが効き、計算上は増える周回でも 1 個も受け取れずに止まる。
 */
export function findPlans(league: League, holdings: Map<number, number>, target: number): Plan[] {
  const others = new Map([...holdings].filter(([id]) => !HUBS.includes(league.currencies[id]!.name)));
  const needed = target - totalValue(league, others).total;
  const plans: Plan[] = [];
  for (const loop of league.loops) {
    let best: Plan | null = null;
    for (let turn = 0; turn < loop.path.length; turn++) {
      if (!HUBS.includes(league.currencies[loop.path[turn]!]!.name)) continue;
      const plan = simulate(league, loop, turn, holdings, needed);
      if (plan && (!best || plan.trades < best.trades || (plan.trades === best.trades && plan.gold < best.gold))) best = plan;
    }
    if (best) plans.push(best);
  }
  return plans.sort((a, b) => a.trades - b.trades || a.gold - b.gold);
}

function simulate(league: League, loop: Loop, turn: number, holdings: Map<number, number>, needed: number): Plan | null {
  const rotate = <T,>(list: T[]) => [...list.slice(turn), ...list.slice(0, turn)];
  const path = rotate(loop.path);
  // 1 周の増え方が「下から 1/4」の値になるよう、各レートを同じ割合だけ下げる。
  const product = loop.rates.reduce((total, r) => total * r, 1);
  const caution = Math.min(1, ((1 + loop.low) / product) ** (1 / path.length));
  const rates = rotate(loop.rates).map((r) => r * caution);
  const supply = rotate(loop.supply);
  const start = path[0]!;

  const stock = new Map<number, number>();
  for (const [id, count] of holdings) if (HUBS.includes(league.currencies[id]!.name)) stock.set(id, count);
  const done: Trade[] = [];
  let gold = 0;
  const trade = (from: number, to: number, rate: number, limit: number): boolean => {
    const get = Math.floor(Math.min(stock.get(from) ?? 0, limit) * rate + 1e-9);
    if (get === 0) return false;
    const give = Math.min(stock.get(from)!, Math.ceil(get / rate - 1e-9));
    stock.set(from, stock.get(from)! - give);
    stock.set(to, (stock.get(to) ?? 0) + get);
    gold += get * (goldPerUnit(league.currencies[to]!.name) ?? NaN);
    done.push({ from, to, give, get });
    return true;
  };
  const value = () => totalValue(league, stock).total;

  for (const id of [...stock.keys()]) {
    const edge = id === start ? undefined : league.edges[id]?.find((e) => e.to === start);
    if (edge) trade(id, start, edge.rate, edge.given * MARKET_SHARE);
  }
  let before = value();
  let firstLap = 0;
  for (let lap = 1; lap <= MAX_LAPS; lap++) {
    for (let i = 0; i < path.length; i++) {
      if (!trade(path[i]!, path[(i + 1) % path.length]!, rates[i]!, supply[i]! * MARKET_SHARE)) return null;
    }
    if (lap === 1) firstLap = done.length;
    const after = value();
    if (after >= needed) return { loop, path, laps: lap, trades: done.length, gold, value: after, first: done.slice(0, firstLap) };
    if (after <= before) return null;
    before = after;
  }
  return null;
}
