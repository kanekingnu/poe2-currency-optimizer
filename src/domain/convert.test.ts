import { describe, expect, test } from "vitest";
import { convertLeague, currentLeagues, MIN_PAIRS } from "./convert";
import { decodeMarket } from "./market";

const currency = (ItemId: number, Text: string) => ({ ItemId, Text, CategoryApiId: "currency", BaseItemTypeId: `Base/${Text}` });
const pair = (one: object, two: object, countOne: number, countTwo: number, Volume: number) => ({
  Volume,
  CurrencyOne: one,
  CurrencyTwo: two,
  CurrencyOneData: { VolumeTraded: countOne, RelativePrice: 5.24994985 },
  CurrencyTwoData: { VolumeTraded: countTwo, RelativePrice: 299.3939155 },
});
const exalted = currency(290, "Exalted Orb");
const divine = currency(291, "Divine Orb");
const filler = Array.from({ length: MIN_PAIRS }, (_, i) => pair(currency(1000 + i, `Item ${i}`), exalted, 10, 20, 20));
const snapshot = { Epoch: 1766570400 };

describe("convertLeague", () => {
  test("レートは取引個数の比になり、RelativePrice には影響されない", () => {
    const { league } = convertLeague("Test", snapshot, [pair(divine, exalted, 100, 28_948, 28_948.4), ...filler])!;
    const [market] = decodeMarket({ version: 2, leagues: [league] });
    const id = (name: string) => market!.currencies.find((c) => c.name === name)!.id;

    const sell = market!.edges[id("Divine Orb")]!.find((e) => e.to === id("Exalted Orb"))!;
    const buy = market!.edges[id("Exalted Orb")]!.find((e) => e.to === id("Divine Orb"))!;
    expect(sell).toMatchObject({ rate: 289.48, volume: 28_948, given: 100, received: 28_948 });
    expect(buy.rate).toBeCloseTo(1 / 289.48);
  });

  test("成立した取引がないペアは捨てる", () => {
    const { league, baseIds } = convertLeague("Test", snapshot, [pair(divine, exalted, 1, 289, 289), pair(divine, currency(5, "Unsold"), 0, 0, 0), ...filler])!;
    expect(league.pairs).toHaveLength(MIN_PAIRS + 1);
    expect(league.currencies.map(([name]) => name)).not.toContain("Unsold");
    expect(baseIds.get("Base/Divine Orb")).toBe(league.currencies.findIndex(([name]) => name === "Divine Orb"));
  });

  test("ペアが少ないリーグは載せない", () => {
    expect(convertLeague("Test", snapshot, [pair(divine, exalted, 1, 289, 289)])).toBeNull();
  });

  test.each([
    ["項目名が変わった", [{ ...pair(divine, exalted, 1, 289, 289), CurrencyOneData: { volumeTraded: 1 } }, ...filler]],
    ["通貨名がない", [pair({ ItemId: 1, CategoryApiId: "currency" }, exalted, 1, 289, 289), ...filler]],
    ["Divine Orb がない", filler],
    ["配列ではない", { error: "x" }],
  ])("%s ときは失敗させる", (_, pairs) => {
    expect(() => convertLeague("Test", snapshot, pairs)).toThrow();
  });

  test("集計時刻がなければ失敗させる", () => {
    expect(() => convertLeague("Test", {}, filler)).toThrow("Epoch");
  });
});

test("開催中のリーグだけを選ぶ", () => {
  expect(currentLeagues([{ Value: "New", IsCurrent: true }, { Value: "Old", IsCurrent: false }])).toEqual(["New"]);
  expect(() => currentLeagues([{ Value: "Old", IsCurrent: false }])).toThrow();
});

test("形の違うデータは読まない", () => {
  expect(() => decodeMarket({ version: 1, leagues: [] })).toThrow();
  expect(() => decodeMarket({ version: 2, leagues: [{ name: "x", epoch: 1, currencies: [], pairs: [[0, 1, 1, 1, 1]], loops: [] }] })).toThrow();
});
