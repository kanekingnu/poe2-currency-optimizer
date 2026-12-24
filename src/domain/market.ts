/** 公開する JSON の形。項目名を繰り返すと大きくなるので、通貨とペアは配列で持つ。 */
export type MarketFile = {
  version: 2;
  leagues: {
    name: string;
    /** 集計した 1 時間の始まり（Unix 秒） */
    epoch: number;
    /** [表示名, 分類] */
    currencies: [string, string][];
    /** [通貨 A の番号, 通貨 B の番号, A の取引個数, B の取引個数, Exalted Orb 換算の取引額] */
    pairs: [number, number, number, number, number][];
    loops: Loop[];
  }[];
};

/** 元の通貨に戻る一巡り。path の最後から最初へ戻る交換も含む。 */
export type Loop = {
  path: number[];
  /** 各交換のレート（履歴の中央値）。rates[i] は path[i] を渡して次を受け取る */
  rates: number[];
  /** 各交換で、1 時間に取引される「渡す側」の個数（中央値） */
  supply: number[];
  /** 1 周の増え方。下から 1/4 の値と中央値 */
  low: number;
  median: number;
  /** 試した回数と、そのうち増えた回数 */
  samples: number;
  wins: number;
};

export type Edge = {
  to: number;
  /** 1 個渡すと受け取れる個数（1 時間の平均） */
  rate: number;
  /** 取引額（Exalted Orb 換算） */
  volume: number;
  /** 渡す側・受け取る側の取引個数 */
  given: number;
  received: number;
};

export type Currency = { id: number; name: string; category: string };
export type League = { name: string; epoch: number; currencies: Currency[]; edges: Edge[][]; loops: Loop[] };

/** JSON を、通貨ごとの行き先の一覧にする。形が違えば例外にする。 */
export function decodeMarket(json: unknown): League[] {
  const file = json as MarketFile;
  if (file?.version !== 2 || !Array.isArray(file.leagues) || file.leagues.length === 0) {
    throw new Error("データの形式が違います");
  }
  return file.leagues.map(({ name, epoch, currencies, pairs, loops }) => {
    const edges: Edge[][] = currencies.map(() => []);
    for (const [a, b, countA, countB, volume] of pairs) {
      const fromA = edges[a];
      const fromB = edges[b];
      if (!fromA || !fromB) throw new Error("ペアの通貨が見つかりません");
      fromA.push({ to: b, rate: countB / countA, volume, given: countA, received: countB });
      fromB.push({ to: a, rate: countA / countB, volume, given: countB, received: countA });
    }
    if (!Array.isArray(loops) || loops.some((l) => l.path.some((id) => !currencies[id]))) throw new Error("周回の通貨が見つかりません");
    return { name, epoch, edges, loops, currencies: currencies.map(([n, category], id) => ({ id, name: n, category })) };
  });
}
