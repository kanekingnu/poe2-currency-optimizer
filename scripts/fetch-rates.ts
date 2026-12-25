// 開催中リーグの取引データを取得し、検査して public/data/rates.json に書く。
// 途中で失敗したら何も書かずに終了コード 1 で終わる。公開中のデータはそのまま残る。
import { mkdir, writeFile } from "node:fs/promises";
import { convertLeague, currentLeagues } from "../src/domain/convert.ts";
import { goldPerUnit } from "../src/domain/gold.ts";
import { findLoops, parseHour } from "../src/domain/loops.ts";
import type { MarketFile } from "../src/domain/market.ts";
import { API, getJson, sleep } from "./api.ts";

/** Grinding Gear Games が公開している、1 時間ごとの取引履歴 */
const HISTORY = "https://web.poecdn.com/api/currency-exchange/poe2";
const HISTORY_HOURS = 24;
const OUT = new URL("../public/data/rates.json", import.meta.url);

const converted: NonNullable<ReturnType<typeof convertLeague>>[] = [];
for (const name of currentLeagues(await getJson(API))) {
  const base = `${API}/${encodeURIComponent(name)}`;
  const result = convertLeague(name, await getJson(`${base}/ExchangeSnapshot`), await getJson(`${base}/SnapshotPairs`));
  if (result) converted.push(result);
  else console.log(`${name}: 取引が少ないため載せません`);
}
if (converted.length === 0) throw new Error("載せられるリーグがありません");

const latest = Math.max(...converted.map(({ league }) => league.epoch));
const history: unknown[] = [];
for (let i = HISTORY_HOURS - 1; i >= 0; i--) {
  history.push(await getJson(`${HISTORY}/${latest - i * 3600}`));
  await sleep(500);
}

for (const { league, baseIds } of converted) {
  const hours = history.map((json) => parseHour(json, league.name, baseIds));
  const covered = hours.filter((h) => h.size > 0).length;
  // リーグ名や ID の対応が変わると、エラーにならず空になる。黙って「候補なし」と見せない。
  if (covered < HISTORY_HOURS / 2) throw new Error(`${league.name} の取引履歴が ${covered} 時間分しか読めません`);
  league.loops = findLoops(hours, league.currencies.map(([name]) => name), (name) => goldPerUnit(name) !== null);
  console.log(
    `${league.name}: ${league.currencies.length} 通貨、${league.pairs.length} ペア、${new Date(league.epoch * 1000).toISOString()} から 1 時間。履歴 ${covered} 時間、増える周回 ${league.loops.length} 件`,
  );
}

// 取引の多いリーグを初期表示にする。
const leagues = converted.map(({ league }) => league).sort((a, b) => b.pairs.length - a.pairs.length);
const file: MarketFile = { version: 2, leagues };
await mkdir(new URL(".", OUT), { recursive: true });
await writeFile(OUT, JSON.stringify(file));
