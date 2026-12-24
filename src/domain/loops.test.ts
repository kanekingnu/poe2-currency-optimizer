import { describe, expect, test } from "vitest";
import { findLoops, parseHour, quantile, type Hour } from "./loops";

const NAMES = ["Exalted Orb", "Divine Orb", "Chaos Orb", "Orb of Annulment", "Unknown Fee"];
const [EX, DIV, CH, ANN, UNK] = [0, 1, 2, 3, 4];
/** [渡す, 受け取る, レート]。どれも Divine 換算で十分な取引量にする */
function hour(pairs: [number, number, number][], units = 1_000_000): Hour {
  const h: Hour = new Map();
  for (const [a, b, rate] of pairs) {
    if (!h.has(a)) h.set(a, new Map());
    if (!h.has(b)) h.set(b, new Map());
    h.get(a)!.set(b, { rate, given: units });
    h.get(b)!.set(a, { rate: 1 / rate, given: units * rate });
  }
  return h;
}
const known = (name: string) => name !== "Unknown Fee";
const base: [number, number, number][] = [[DIV, EX, 300], [DIV, CH, 25], [CH, EX, 12]];

describe("findLoops", () => {
  test("続けて増える周回を見つけ、同じ周回を重ねて数えない", () => {
    // Exalted 100 → Annulment 1 → Divine 0.4（= Exalted 120）
    const hours = Array.from({ length: 24 }, () => hour([...base, [ANN, EX, 100], [ANN, DIV, 0.4]]));
    const loops = findLoops(hours, NAMES, known).filter((l) => l.path.length === 3);
    expect(loops).toHaveLength(1);
    expect(loops[0]).toMatchObject({ path: [EX, ANN, DIV], low: 0.2, median: 0.2, wins: 22, samples: 22 });
  });

  test("同じ時刻なら得に見えても、交換する間に消える差は拾わない", () => {
    // 相場全体が 1 時間おきに上下し、どの時刻を切り取っても差は 0
    const hours = Array.from({ length: 24 }, (_, t) => {
      const price = t % 2 ? 100 : 130;
      return hour([...base, [ANN, EX, price], [ANN, DIV, price / 300]]);
    });
    expect(findLoops(hours, NAMES, known)).toEqual([]);
  });

  test("手数料のわからない通貨と、取引の細いペアは使わない", () => {
    const unknown = Array.from({ length: 24 }, () => hour([...base, [UNK, EX, 100], [UNK, DIV, 0.4]]));
    expect(findLoops(unknown, NAMES, known)).toEqual([]);
    const thin = Array.from({ length: 24 }, () => {
      const h = hour(base);
      for (const [k, v] of hour([[ANN, EX, 100], [ANN, DIV, 0.4]], 50)) h.set(k, new Map([...(h.get(k) ?? []), ...v]));
      return h;
    });
    expect(findLoops(thin, NAMES, known)).toEqual([]);
  });
});

test("公式の履歴から、指定したリーグの成立した取引だけを読む", () => {
  const ids = new Map([["m/Ex", EX], ["m/Div", DIV]]);
  const market = (league: string, a: number, b: number) => ({ league, market_id: "m/Div|m/Ex", volume_traded: { "m/Div": a, "m/Ex": b } });
  const parsed = parseHour({ markets: [market("Other", 1, 1), market("Main", 10, 3000)] }, "Main", ids);
  expect(parsed.get(DIV)?.get(EX)).toEqual({ rate: 300, given: 10 });
  expect(parsed.get(EX)?.get(DIV)).toEqual({ rate: 1 / 300, given: 3000 });
  expect(parseHour({ markets: [market("Main", 0, 3000)] }, "Main", ids).size).toBe(0);
  expect(() => parseHour({ error: 1 }, "Main", ids)).toThrow();
});

test("分位点", () => {
  expect(quantile([4, 1, 3, 2, 5], 0.25)).toBe(2);
  expect(quantile([], 0.5)).toBeNaN();
});
