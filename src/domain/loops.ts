import type { Loop } from "./market.ts";
import { HUBS } from "./routes.ts";

/** 1 時間分の取引。通貨の番号 → 相手の番号 → レートと、渡された個数 */
export type Hour = Map<number, Map<number, { rate: number; given: number }>>;

export const LOOP_STEPS = 4;
/** 細い市場では、少し交換しただけで相場が動く。Divine Orb 換算でこの額以上の取引を求める。 */
const MIN_HOURLY_DIVINE = 100;
/** これだけの時間で取引がなければ、続けて使えるペアとはみなさない。 */
const MIN_PRESENCE = 0.75;
const MIN_LOW = 0.01;
const KEEP = 80;

/** 公式の取引履歴 1 時間分から、指定したリーグの取引を取り出す。 */
export function parseHour(json: unknown, leagueName: string, baseIds: Map<string, number>): Hour {
  const markets = (json as { markets?: unknown })?.markets;
  if (!Array.isArray(markets)) throw new Error("取引履歴に markets がありません");
  const hour: Hour = new Map();
  const add = (from: number, to: number, given: number, received: number) => {
    if (!hour.has(from)) hour.set(from, new Map());
    hour.get(from)!.set(to, { rate: received / given, given });
  };
  for (const market of markets as { league: string; market_id: string; volume_traded: Record<string, number> }[]) {
    if (market.league !== leagueName) continue;
    const [baseA = "", baseB = ""] = market.market_id.split("|");
    const a = baseIds.get(baseA);
    const b = baseIds.get(baseB);
    const countA = market.volume_traded[baseA] ?? 0;
    const countB = market.volume_traded[baseB] ?? 0;
    if (a === undefined || b === undefined || !(countA > 0) || !(countB > 0)) continue;
    add(a, b, countA, countB);
    add(b, a, countB, countA);
  }
  return hour;
}

export function quantile(values: number[], q: number): number {
  const sorted = [...values].sort((x, y) => x - y);
  return sorted[Math.floor((sorted.length - 1) * q)] ?? NaN;
}

/**
 * 交換して元の通貨に戻ると増える周回を探す。
 *
 * 同じ時刻のレートを掛け合わせると、実際にはできない交換を評価してしまう。
 * そこで「1 つめは t 時、2 つめは t+1 時」と 1 時間ずつ遅らせ、履歴の中で繰り返し試す。
 * 手数料のわからない通貨は、費用を示せないので使わない。
 */
export function findLoops(hours: Hour[], names: string[], hasGold: (name: string) => boolean): Loop[] {
  const isHub = (id: number) => HUBS.includes(names[id]!);
  const divine = names.indexOf("Divine Orb");
  const usable = new Map<number, Map<number, { rate: number; supply: number }>>();

  const hubPrice = new Map<number, number>([[divine, 1]]);
  for (const id of names.keys()) {
    if (isHub(id) && id !== divine) hubPrice.set(id, quantile(hours.flatMap((h) => h.get(id)?.get(divine)?.rate ?? []), 0.5));
  }
  const pairs = new Set(hours.flatMap((h) => [...h].flatMap(([from, tos]) => [...tos.keys()].map((to) => `${from}-${to}`))));
  for (const key of pairs) {
    const [from, to] = key.split("-").map(Number) as [number, number];
    // 主要な通貨を含まないペアは、取引が細い。
    if ((!isHub(from) && !isHub(to)) || !hasGold(names[from]!) || !hasGold(names[to]!)) continue;
    const trades = hours.flatMap((h) => h.get(from)?.get(to) ?? []);
    if (trades.length < hours.length * MIN_PRESENCE) continue;
    const supply = quantile(trades.map((t) => t.given), 0.5);
    const rate = quantile(trades.map((t) => t.rate), 0.5);
    const value = isHub(from) ? supply * hubPrice.get(from)! : supply * rate * hubPrice.get(to)!;
    if (!(value >= MIN_HOURLY_DIVINE)) continue;
    if (!usable.has(from)) usable.set(from, new Map());
    usable.get(from)!.set(to, { rate, supply });
  }

  const loops: Loop[] = [];
  const evaluate = (path: number[]) => {
    const step = (i: number) => [path[i]!, path[(i + 1) % path.length]!] as const;
    const gains: number[] = [];
    for (let t = 0; t + path.length <= hours.length; t++) {
      let total = 1;
      for (let i = 0; i < path.length; i++) {
        const [from, to] = step(i);
        total *= hours[t + i]!.get(from)?.get(to)?.rate ?? NaN;
      }
      if (Number.isFinite(total)) gains.push(total - 1);
    }
    const low = quantile(gains, 0.25);
    if (gains.length < hours.length / 2 || !(low >= MIN_LOW)) return;
    const edges = path.map((_, i) => usable.get(step(i)[0])!.get(step(i)[1])!);
    loops.push({
      path,
      rates: edges.map((e) => Number(e.rate.toPrecision(6))),
      supply: edges.map((e) => Math.round(e.supply)),
      low: Number(low.toFixed(4)),
      median: Number(quantile(gains, 0.5).toFixed(4)),
      samples: gains.length,
      wins: gains.filter((g) => g > 0).length,
    });
  };
  // どの周回も主要な通貨を通る。いちばん番号の小さい主要通貨から始めて、同じ周回を 1 度だけ数える。
  const visit = (path: number[]) => {
    const start = path[0]!;
    for (const to of usable.get(path.at(-1)!)?.keys() ?? []) {
      if (to === start) {
        if (path.length >= 3) evaluate(path);
      } else if (path.length < LOOP_STEPS && !path.includes(to) && !(isHub(to) && to < start)) {
        visit([...path, to]);
      }
    }
  };
  for (const id of names.keys()) if (isHub(id)) visit([id]);
  return loops.sort((a, b) => b.low - a.low).slice(0, KEEP);
}
