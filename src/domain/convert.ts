import type { MarketFile } from "./market.ts";

/** 主要な通貨のどちらかが欠けていたら、応答がおかしいとみなす。 */
const REQUIRED = ["Exalted Orb", "Divine Orb"];
/** 始まったばかりや過疎のリーグは、ルートを比べられるほどペアがないので載せない。 */
export const MIN_PAIRS = 30;

type Fields = Record<string, unknown>;

function fields(value: unknown, where: string): Fields {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(`${where} がありません`);
  return value as Fields;
}

function text(obj: Fields, key: string): string {
  const value = obj[key];
  if (typeof value !== "string" || value === "") throw new Error(`${key} が文字列ではありません: ${JSON.stringify(value)}`);
  return value;
}

function amount(obj: Fields, key: string): number {
  const value = obj[key];
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new Error(`${key} が 0 以上の数ではありません: ${JSON.stringify(value)}`);
  }
  return value;
}

/** 開催中のリーグ名。 */
export function currentLeagues(json: unknown): string[] {
  if (!Array.isArray(json)) throw new Error("リーグ一覧が配列ではありません");
  const names = json.map((v) => fields(v, "リーグ")).filter((l) => l.IsCurrent === true).map((l) => text(l, "Value"));
  if (names.length === 0) throw new Error("開催中のリーグがありません");
  return names;
}

/**
 * POE2 Scout の応答を、画面で使う形にする。項目が欠けていたら例外にし、おかしなデータを公開しない。
 * ペアが少なすぎるリーグは null を返す。
 *
 * レートは取引個数（VolumeTraded）の比から求める。RelativePrice は「相手の個数 ÷ 自分の個数 × 相手の
 * 基準価格」なので、2 つの RelativePrice を割っても、そのペアのレートにはならない。
 */
export function convertLeague(
  name: string,
  snapshot: unknown,
  pairs: unknown,
): { league: MarketFile["leagues"][number]; baseIds: Map<string, number> } | null {
  const epoch = amount(fields(snapshot, "集計時刻"), "Epoch");
  if (!Array.isArray(pairs)) throw new Error("ペア一覧が配列ではありません");

  const ids = new Map<number, number>();
  const currencies: [string, string][] = [];
  // 公式の取引履歴は、名前ではなくこの ID で通貨を表す。
  const baseIds = new Map<string, number>();
  const idOf = (value: unknown): number => {
    const currency = fields(value, "通貨");
    const itemId = amount(currency, "ItemId");
    const known = ids.get(itemId);
    if (known !== undefined) return known;
    const id = currencies.push([text(currency, "Text"), text(currency, "CategoryApiId")]) - 1;
    ids.set(itemId, id);
    if (typeof currency.BaseItemTypeId === "string") baseIds.set(currency.BaseItemTypeId, id);
    return id;
  };

  const converted: [number, number, number, number, number][] = [];
  for (const value of pairs) {
    const pair = fields(value, "ペア");
    const countOne = amount(fields(pair.CurrencyOneData, "CurrencyOneData"), "VolumeTraded");
    const countTwo = amount(fields(pair.CurrencyTwoData, "CurrencyTwoData"), "VolumeTraded");
    const volume = Math.round(amount(pair, "Volume"));
    // 注文があっただけで取引が成立していないペアは、レートを決められない。
    if (countOne === 0 || countTwo === 0) continue;
    converted.push([idOf(pair.CurrencyOne), idOf(pair.CurrencyTwo), countOne, countTwo, volume]);
  }
  if (converted.length < MIN_PAIRS) return null;

  const names = new Set(currencies.map(([n]) => n));
  for (const required of REQUIRED) if (!names.has(required)) throw new Error(`${name} に ${required} がありません`);
  return { league: { name, epoch, currencies, pairs: converted, loops: [] }, baseIds };
}
