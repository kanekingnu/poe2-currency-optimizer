// 取得したデータで、経由ルートの差がどのくらい出るかを表示する。基準の値を見直すときに使う。
import { readFile } from "node:fs/promises";
import { decodeMarket } from "../src/domain/market.ts";
import { findPlans } from "../src/domain/plan.ts";
import { findRoutes } from "../src/domain/routes.ts";

const leagues = decodeMarket(JSON.parse(await readFile(new URL("../public/data/rates.json", import.meta.url), "utf8")));
for (const league of leagues) {
  const name = (id: number) => league.currencies[id]!.name;
  for (const hubsOnly of [true, false]) for (const minVolume of [1_000, 10_000, 100_000]) {
    let compared = 0;
    const best: { gain: number; path: string }[] = [];
    league.edges.forEach((edges, from) => {
      for (const direct of edges) {
        if (direct.volume < minVolume) continue;
        compared++;
        const top = findRoutes(league, from, direct.to, { minVolume, hubsOnly, limit: 1 }).detours[0];
        if (top?.gain) best.push({ gain: top.gain, path: [from, ...top.steps.map((s) => s.to)].map(name).join(" → ") });
      }
    });
    best.sort((a, b) => a.gain - b.gain);
    const at = (q: number) => `${((best[Math.floor((best.length - 1) * q)]?.gain ?? 0) * 100).toFixed(1)}%`;
    console.log(`${league.name}（${hubsOnly ? "主要通貨" : "全通貨"}経由、取引額 ${minVolume} 以上）: ${compared} 通り中 ${best.length} 通りに候補。差の中央値 ${at(0.5)}、上位 10% ${at(0.9)}、最大 ${at(1)}`);
    for (const b of best.slice(-2)) console.log(`  +${(b.gain * 100).toFixed(1)}% ${b.path}`);
  }
  for (const [a, b] of [["Divine Orb", "Exalted Orb"], ["Exalted Orb", "Divine Orb"], ["Divine Orb", "Chaos Orb"], ["Chaos Orb", "Exalted Orb"]]) {
    const id = (n?: string) => league.currencies.find((c) => c.name === n)?.id ?? -1;
    const { direct, detours } = findRoutes(league, id(a), id(b), { minVolume: 10_000, hubsOnly: true, limit: 1 });
    console.log(`  ${a} → ${b}: 直接 ${direct?.rate.toPrecision(4)}、最良 ${detours[0] ? `${detours[0].rate.toPrecision(4)} (${detours[0].steps.map((s) => name(s.to)).join(" → ")})` : "なし"}`);
  }
  const divine = league.currencies.find((c) => c.name === "Divine Orb")!.id;
  for (const [have, target] of [[1, 2], [10, 20], [100, 200]] as const) {
    const plans = findPlans(league, new Map([[divine, have]]), target);
    console.log(`  ${have} → ${target} Divine: ${plans.length} 件`);
    for (const p of plans.slice(0, 3)) {
      console.log(`    ${p.path.map(name).join(" → ")}: ${p.laps} 周 ${p.trades} 回、${Math.round(p.gold)} ゴールド、1 周 +${(p.loop.low * 100).toFixed(1)}%（${p.loop.wins}/${p.loop.samples}）`);
      if (have === 1) console.log(`      ${p.first.map((t) => `${t.give} ${name(t.from)} → ${t.get} ${name(t.to)}`).join("、")}`);
    }
  }
}
