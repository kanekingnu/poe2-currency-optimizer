import { describe, expect, test } from "vitest";
import { decodeMarket } from "./market";
import { exceedsMarket, findRoutes } from "./routes";

const [A, B, C, D, E] = [0, 1, 2, 3, 4];
type Pair = [number, number, number, number, number];
const league = (pairs: Pair[]) =>
  decodeMarket({ version: 2, leagues: [{ name: "Test", epoch: 0, currencies: ["A", "B", "C", "D", "E"].map((n) => [n, "x"]), pairs, loops: [] }] })[0]!;
/** from 1 個 = to rate 個 の、取引が十分にあるペア */
const p = (from: number, to: number, rate: number, volume = 50_000): Pair => [from, to, 10_000, 10_000 * rate, volume];
const all = (minVolume: number) => ({ minVolume, hubsOnly: false });
const via = (route: { steps: { to: number }[] }) => route.steps.map((s) => s.to);

describe("findRoutes", () => {
  test("直接より多く受け取れるルートを、受取数の多い順に返す", () => {
    const { direct, detours } = findRoutes(league([p(A, B, 2), p(A, C, 3), p(C, B, 1), p(A, D, 5), p(D, B, 0.5)]), A, B, all(0));
    expect(direct?.rate).toBe(2);
    expect(detours.map(via)).toEqual([[C, B], [D, B]]);
    expect(detours[0]!.rate).toBeCloseTo(3);
    expect(detours[0]!.gain).toBeCloseTo(0.5);
  });

  // 以前の実装は、1 回の交換ごとに一定の重みを足していたため、これを見落としていた。
  test("別の場所に極端に大きいレートがあっても、得な遠回りを見落とさない", () => {
    const { detours } = findRoutes(league([p(A, B, 2), p(A, C, 3), p(C, B, 1), p(B, E, 100)]), A, B, all(0));
    expect(detours.map(via)).toEqual([[C, B]]);
  });

  test("3 回の交換まで調べ、同じ通貨は 2 度通らない", () => {
    const { detours } = findRoutes(league([p(A, B, 1), p(A, C, 2), p(C, D, 2), p(D, B, 2), p(D, E, 9), p(E, B, 9)]), A, B, all(0));
    expect(detours.map(via)).toEqual([[C, D, B]]);
    expect(detours[0]!.rate).toBeCloseTo(8);
  });

  test("交換を増やしても 1% 以上良くならないルートは出さない", () => {
    expect(findRoutes(league([p(A, B, 2), p(A, C, 2.01), p(C, B, 1)]), A, B, all(0)).detours).toEqual([]);
    const { detours } = findRoutes(league([p(A, B, 1), p(A, C, 2), p(C, B, 1), p(C, D, 1.005), p(D, B, 1)]), A, B, all(0));
    expect(detours.map(via)).toEqual([[C, B]]);
  });

  test("取引の少ないペアは経由に使わないが、直接交換は比較のために返す", () => {
    const thin = league([p(A, B, 2, 5), p(A, C, 9, 5), p(C, B, 1), [A, D, 3, 90_000, 90_000], p(D, B, 1)]);
    const { direct, detours } = findRoutes(thin, A, B, all(1000));
    expect(direct?.rate).toBe(2);
    expect(detours).toEqual([]);
  });

  test("直接のペアがなければ、増え方は出さない", () => {
    const { direct, detours } = findRoutes(league([p(A, C, 2), p(C, B, 2)]), A, B, all(0));
    expect(direct).toBeNull();
    expect(detours[0]).toMatchObject({ rate: 4, gain: null });
  });

  test("どの通貨も 1 つの価格で決まるなら、得なルートはない", () => {
    const price = [1, 5, 20, 380, 7];
    const pairs = price.flatMap((a, i) => price.slice(i + 1).map((b, j) => p(i, i + 1 + j, a / b)));
    for (const from of [A, B, C, D, E]) for (const to of [A, B, C, D, E]) expect(findRoutes(league(pairs), from, to, all(0)).detours).toEqual([]);
  });
});

test("途中のペアの取引量に対して数量が大きすぎるかを調べる", () => {
  const route = findRoutes(league([p(A, C, 10), [C, B, 1000, 1000, 50_000]]), A, B, all(0)).detours[0]!;
  expect(exceedsMarket(route, 10)).toBe(false);
  expect(exceedsMarket(route, 11)).toBe(true);
});

test("標準では、主要な通貨だけを経由に使う", () => {
  const [market] = decodeMarket({
    version: 2,
    leagues: [{ name: "Test", epoch: 0, currencies: ["A", "B", "Chaos Orb", "D"].map((n) => [n, "x"]), pairs: [p(A, B, 1), p(A, C, 2), p(C, B, 1), p(A, D, 9), p(D, B, 1)], loops: [] }],
  });
  expect(findRoutes(market!, A, B, { minVolume: 0, hubsOnly: true }).detours.map(via)).toEqual([[C, B]]);
  expect(findRoutes(market!, A, B, { minVolume: 0, hubsOnly: false }).detours.map(via)).toEqual([[D, B], [C, B]]);
});
