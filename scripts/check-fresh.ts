// 公開中のデータより新しい集計があるかを調べ、GitHub Actions の出力 update に書く。
// 調べられないときは更新に進む。本当に取得できなければ、次の取得で失敗して前回のサイトが残る。
import { appendFile } from "node:fs/promises";
import { currentLeagues } from "../src/domain/convert.ts";
import { needsUpdate } from "../src/domain/fresh.ts";
import { API, getJson } from "./api.ts";

const PUBLISHED = "https://kanekingnu.github.io/poe2-currency-optimizer/data/rates.json";

async function check(): Promise<boolean> {
  if (process.env.FORCE === "true") return true;
  try {
    const epochs: number[] = [];
    for (const name of currentLeagues(await getJson(API))) {
      const snapshot = (await getJson(`${API}/${encodeURIComponent(name)}/ExchangeSnapshot`)) as { Epoch: number };
      if (!Number.isFinite(snapshot.Epoch)) throw new Error(`${name} の集計時刻がありません`);
      epochs.push(snapshot.Epoch);
    }
    return needsUpdate(await getJson(PUBLISHED), epochs);
  } catch (error) {
    console.log("::warning::新しい集計があるか確かめられませんでした", error);
    return true;
  }
}

const update = await check();
console.log(update ? "新しい集計があるので更新します" : "公開中のデータが最新です");
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `update=${update}\n`);
