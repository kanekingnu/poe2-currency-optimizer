// POE2 Scout から開催中リーグの取引データを取得し、検査して public/data/rates.json に書く。
// 途中で失敗したら何も書かずに終了コード 1 で終わる。公開中のデータはそのまま残る。
import { mkdir, writeFile } from "node:fs/promises";
import { convertLeague, currentLeagues } from "../src/domain/convert.ts";
import type { MarketFile } from "../src/domain/market.ts";

const API = "https://api.poe2scout.com/poe2/Leagues";
const OUT = new URL("../public/data/rates.json", import.meta.url);
// 継続して使う場合は連絡先を入れるよう、POE2 Scout の README で求められている。
const USER_AGENT = "poe2-currency-optimizer/0.2 (contact: https://github.com/kanekingnu/poe2-currency-optimizer/issues)";
const ATTEMPTS = 3;

async function getJson(url: string): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(60_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (error) {
      if (attempt === ATTEMPTS) throw new Error(`${url} を取得できませんでした`, { cause: error });
      await new Promise((resolve) => setTimeout(resolve, attempt * 10_000));
    }
  }
}

const leagues: MarketFile["leagues"] = [];
for (const name of currentLeagues(await getJson(API))) {
  const base = `${API}/${encodeURIComponent(name)}`;
  const league = convertLeague(name, await getJson(`${base}/ExchangeSnapshot`), await getJson(`${base}/SnapshotPairs`));
  if (!league) {
    console.log(`${name}: 取引が少ないため載せません`);
    continue;
  }
  console.log(`${name}: ${league.currencies.length} 通貨、${league.pairs.length} ペア、${new Date(league.epoch * 1000).toISOString()} から 1 時間`);
  leagues.push(league);
}
if (leagues.length === 0) throw new Error("載せられるリーグがありません");

// 取引の多いリーグを初期表示にする。
leagues.sort((a, b) => b.pairs.length - a.pairs.length);
const file: MarketFile = { version: 1, leagues };
await mkdir(new URL(".", OUT), { recursive: true });
await writeFile(OUT, JSON.stringify(file));
