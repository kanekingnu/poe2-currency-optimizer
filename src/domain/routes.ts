import type { Edge, League } from "./market.ts";

export const MAX_STEPS = 3;
/** 途中で使うペアは、両側ともこの個数以上の取引を求める。少ないと 1 件の取引で平均が大きく動く。 */
export const MIN_UNITS = 50;
/** 交換が 1 回増えるなら、少なくとも 1% は良くならないと候補にしない。平均値の誤差を拾わないため。 */
export const MIN_GAIN = 0.01;

/**
 * 標準で経由に使う通貨。取引が多く、互いのレートがほぼ一致している。
 * 全通貨を経由の候補にすると、何百通りの中から平均がたまたま大きくずれたものを選んでしまう。
 */
export const HUBS = ["Exalted Orb", "Divine Orb", "Chaos Orb"];
/** これを超える差は、本当の割安さより、平均のゆがみを疑う。 */
export const SUSPICIOUS_GAIN = 0.2;

export type Step = Edge & { from: number };
export type Route = {
  steps: Step[];
  /** 1 個渡すと最後に受け取れる個数 */
  rate: number;
  /** 直接交換と比べた増え方。0.1 なら 10% 多い。直接のペアがなければ null */
  gain: number | null;
};
export type RouteResult = { direct: Route | null; detours: Route[] };

/**
 * 直接交換と、それより多く受け取れそうな経由ルートを、多い順に返す。
 *
 * 交換は 3 回までなので、条件に合う道順をすべて調べる。同じ通貨は 2 度通らない。
 * 直接交換は比較の基準なので、取引が少なくても返す。
 */
export function findRoutes(
  league: League,
  from: number,
  to: number,
  { minVolume, hubsOnly, limit = 4 }: { minVolume: number; hubsOnly: boolean; limit?: number },
): RouteResult {
  if (from === to) return { direct: null, detours: [] };

  const directEdge = league.edges[from]?.find((e) => e.to === to);
  const direct: Route | null = directEdge ? { steps: [{ ...directEdge, from }], rate: directEdge.rate, gain: 0 } : null;

  const found: Route[] = [];
  const visit = (at: number, steps: Step[], rate: number) => {
    for (const edge of league.edges[at] ?? []) {
      if (edge.volume < minVolume || edge.given < MIN_UNITS || edge.received < MIN_UNITS) continue;
      if (edge.to === from || steps.some((s) => s.to === edge.to)) continue;
      const next = [...steps, { ...edge, from: at }];
      const total = rate * edge.rate;
      if (edge.to === to) {
        if (next.length > 1) found.push({ steps: next, rate: total, gain: direct ? total / direct.rate - 1 : null });
      } else if (next.length < MAX_STEPS && (!hubsOnly || HUBS.includes(league.currencies[edge.to]!.name))) {
        visit(edge.to, next, total);
      }
    }
  };
  visit(from, [], 1);

  // 交換回数ごとに「それより短いルートの最良」を求め、手間に見合わないものを落とす。
  let best = direct?.rate ?? 0;
  const worthwhile: Route[] = [];
  for (let count = 2; count <= MAX_STEPS; count++) {
    const sameLength = found.filter((r) => r.steps.length === count && r.rate >= best * (1 + MIN_GAIN));
    worthwhile.push(...sameLength);
    best = sameLength.reduce((max, r) => Math.max(max, r.rate), best);
  }
  worthwhile.sort((a, b) => b.rate - a.rate);
  return { direct, detours: worthwhile.slice(0, limit) };
}

/** 取引量に対して大きすぎる数量。1 時間の取引の 1 割を超えると、平均のレートで交換しきれないとみなす。 */
export function exceedsMarket(route: Route, amount: number): boolean {
  let carried = amount;
  return route.steps.some((step) => {
    const tooMuch = carried > step.given * 0.1;
    carried *= step.rate;
    return tooMuch;
  });
}
