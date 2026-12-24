import { describe, expect, test } from "vitest";
import { goldPerUnit, totalGold } from "./gold";
import { decodeMarket, type Loop } from "./market";
import { findPlans, totalValue } from "./plan";
import { priceInDivine } from "./value";

const [EX, DIV, CH, ANN, ODD] = [0, 1, 2, 3, 4];
const loop = (path: number[], rates: number[], low: number, supply = 1_000_000): Loop => ({
  path, rates, low, median: low, samples: 22, wins: 20, supply: path.map(() => supply),
});
const league = (loops: Loop[]) =>
  decodeMarket({
    version: 2,
    leagues: [{
      name: "Test", epoch: 0,
      currencies: [["Exalted Orb", "x"], ["Divine Orb", "x"], ["Chaos Orb", "x"], ["Orb of Annulment", "x"], ["No Price", "x"]],
      pairs: [[DIV, EX, 10_000, 3_000_000, 3_000_000], [DIV, CH, 10_000, 250_000, 3_000_000], [CH, EX, 10_000, 120_000, 120_000], [ANN, EX, 1000, 100_000, 100_000], [ANN, DIV, 5000, 2000, 600_000], [ODD, ANN, 5, 5, 5]],
      loops,
    }],
  })[0]!;

test("Divine 換算には、取引額の多い相手とのレートを使う", () => {
  const market = league([]);
  expect(priceInDivine(market, ANN)).toBeCloseTo(0.4);
  expect(priceInDivine(market, EX)).toBeCloseTo(1 / 300);
  expect(totalValue(market, new Map([[DIV, 1], [EX, 150], [ODD, 3]]))).toEqual({ total: 1.5, unknown: [ODD] });
});

test("手数料は受け取る側の個数で決まり、不明な通貨があれば合計を出さない", () => {
  expect(goldPerUnit("Divine Orb")).toBe(800);
  expect(goldPerUnit("toString")).toBeNull();
  expect(totalGold([{ name: "Chaos Orb", amount: 25 }, { name: "Divine Orb", amount: 1 }])).toBe(4800);
  expect(totalGold([{ name: "No Price", amount: 1 }])).toBeNull();
});

describe("findPlans", () => {
  const good = loop([EX, ANN, DIV], [0.01, 0.4, 300], 0.2);

  test("目標に届くまでの周回数・交換回数・手数料を出す", () => {
    const [plan] = findPlans(league([good]), new Map([[DIV, 100]]), 140);
    expect(plan).toMatchObject({ laps: 2, trades: 6 });
    expect(plan!.value).toBeGreaterThanOrEqual(140);
    // 1 周目だけで 30,000 Exalted × 120 はかかる
    expect(plan!.gold).toBeGreaterThan(3_600_000);
    expect(plan!.first[0]).toEqual({ from: DIV, to: EX, give: 100, get: 30_000 });
  });

  test("端数は受け取れないので、元手が足りなければ回らない", () => {
    // Annulment 3 個は Divine 1.2 個ぶん。受け取れるのは 1 個だけで、増えない
    expect(findPlans(league([loop([DIV, EX, ANN], [300, 0.01, 0.4], 0.2)]), new Map([[DIV, 1]]), 1000)).toEqual([]);
    // 細かい Chaos で受け取るなら、少ない元手でも回る
    expect(findPlans(league([loop([EX, ANN, CH], [0.01, 10, 12], 0.2)]), new Map([[DIV, 1]]), 2)).toHaveLength(1);
  });

  test("市場の 1 割を超える分は回さない", () => {
    const [wide] = findPlans(league([good]), new Map([[DIV, 100]]), 140);
    const [narrow] = findPlans(league([{ ...good, supply: [100_000, 1000, 1000] }]), new Map([[DIV, 100]]), 140);
    expect(narrow!.laps).toBeGreaterThan(wide!.laps);
    for (const t of narrow!.first.filter((x) => x.from === EX)) expect(t.give).toBeLessThanOrEqual(10_000);
  });

  test("元手は主要な通貨だけ。ほかの持ち物は売らずに合計へ入れる", () => {
    expect(findPlans(league([good]), new Map([[ANN, 100]]), 100)).toEqual([]);
    const [plan] = findPlans(league([good]), new Map([[DIV, 100], [ANN, 100]]), 155);
    expect(plan!.laps).toBe(1); // 40 は Annulment が占めるので、増やすのは 115 まで
  });
});
