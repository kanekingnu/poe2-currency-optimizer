"use client";

import { useMemo, useState } from "react";
import { parseAmount } from "@/domain/format";
import type { Currency, League } from "@/domain/market";
import { findRoutes } from "@/domain/routes";
import { CurrencyPicker } from "./currency-picker";
import { Goal } from "./goal";
import styles from "./planner.module.css";
import { RouteCard } from "./route-card";
import { useMarket } from "./use-market";

const VOLUMES = [
  { value: 1_000, label: "1,000 以上（候補を多く）" },
  { value: 10_000, label: "10,000 以上（標準）" },
  { value: 100_000, label: "100,000 以上（活発なペアだけ）" },
];
const HOUR = 3600;
/** 集計は 1 時間ごとで、反映にもしばらくかかる。これより古ければ更新が止まっているとみなす。 */
const STALE_HOURS = 4;

export function Planner({ dataUrl }: { dataUrl: string }) {
  const market = useMarket(dataUrl);
  if (market.status === "loading") return <p role="status">取引データを読み込んでいます…</p>;
  if (market.status === "error") {
    return (
      <div role="alert" className={styles.error}>
        <p>取引データを読み込めませんでした。通信状態を確かめてください。</p>
        <button type="button" onClick={market.retry}>
          もう一度読み込む
        </button>
      </div>
    );
  }
  return <Tools leagues={market.leagues} loadedAt={market.loadedAt} />;
}

function Tools({ leagues, loadedAt }: { leagues: League[]; loadedAt: number }) {
  const [tool, setTool] = useState<"route" | "goal">("route");
  const [leagueName, setLeagueName] = useState(leagues[0]!.name);
  const league = leagues.find((l) => l.name === leagueName) ?? leagues[0]!;
  return (
    <>
      <div className={styles.bar}>
        <nav aria-label="機能">
          <button type="button" aria-current={tool === "route" ? "page" : undefined} onClick={() => setTool("route")}>
            ルートを探す
          </button>
          <button type="button" aria-current={tool === "goal" ? "page" : undefined} onClick={() => setTool("goal")}>
            目標まで増やす
          </button>
        </nav>
        <label>
          リーグ
          <select value={league.name} onChange={(e) => setLeagueName(e.target.value)}>
            {leagues.map((l) => (
              <option key={l.name}>{l.name}</option>
            ))}
          </select>
        </label>
      </div>
      <Period epoch={league.epoch} now={loadedAt} />
      {tool === "route" ? <Search league={league} /> : <Goal key={league.name} league={league} />}
    </>
  );
}

function Search({ league }: { league: League }) {
  // 通貨の番号はリーグごとに違うので、名前で覚える。リーグを変えても選択が残る。
  const [fromName, setFromName] = useState("Divine Orb");
  const [toName, setToName] = useState("Exalted Orb");
  const [amountText, setAmountText] = useState("1");
  const [minVolume, setMinVolume] = useState(10_000);
  const [hubsOnly, setHubsOnly] = useState(true);

  const sorted = useMemo(() => [...league.currencies].sort((a, b) => a.name.localeCompare(b.name, "en")), [league]);
  const find = (name: string, fallback: string): Currency =>
    sorted.find((c) => c.name === name) ?? sorted.find((c) => c.name === fallback) ?? sorted[0]!;
  const from = find(fromName, "Divine Orb");
  const to = find(toName, "Exalted Orb");
  const amount = parseAmount(amountText);

  const { direct, detours } = useMemo(
    () => findRoutes(league, from.id, to.id, { minVolume, hubsOnly }),
    [league, from, to, minVolume, hubsOnly],
  );

  return (
    <div className={styles.layout}>
      <section aria-label="条件" className={styles.form}>
        <CurrencyPicker label="渡す通貨" currencies={sorted} value={from} onChange={(c) => setFromName(c.name)} />
        <button
          type="button"
          className={styles.swap}
          onClick={() => {
            setFromName(to.name);
            setToName(from.name);
          }}
        >
          <span aria-hidden="true">⇅</span> 入れ替える
        </button>
        <CurrencyPicker label="受け取る通貨" currencies={sorted} value={to} onChange={(c) => setToName(c.name)} />
        <label>
          渡す数量
          <input
            inputMode="decimal"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            aria-invalid={amount === null}
            aria-describedby={amount === null ? "amount-error" : undefined}
          />
        </label>
        {amount === null && (
          <p id="amount-error" className={styles.invalid}>
            0 より大きい数を入れてください。
          </p>
        )}
        <label>
          経由する通貨
          <select value={hubsOnly ? "hubs" : "all"} onChange={(e) => setHubsOnly(e.target.value === "hubs")}>
            <option value="hubs">Exalted・Divine・Chaos（標準）</option>
            <option value="all">すべての通貨（参考）</option>
          </select>
          {!hubsOnly && <small>差は大きくなりますが、手数料や値動きの影響も受けやすくなります。</small>}
        </label>
        <label>
          経由に使うペアの取引額
          <select value={minVolume} onChange={(e) => setMinVolume(Number(e.target.value))}>
            {VOLUMES.map((v) => (
              <option key={v.value} value={v.value}>
                {v.label}
              </option>
            ))}
          </select>
          <small>1 時間あたり、Exalted Orb 換算</small>
        </label>
      </section>

      <section aria-labelledby="result-title">
        <h2 id="result-title" className={styles.title}>
          {from.name} → {to.name}
        </h2>
        <p role="status" className={styles.summary}>
          {summary(from === to, direct !== null, detours.length)}
        </p>
        {amount !== null && (
          <ul className={styles.routes}>
            {[...detours, ...(direct ? [direct] : [])].map((route) => (
              <RouteCard
                key={route.steps.map((s) => s.to).join("-")}
                route={route}
                currencies={league.currencies}
                amount={amount}
                minVolume={minVolume}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Period({ epoch, now }: { epoch: number; now: number }) {
  const hours = Math.floor((now / 1000 - epoch - HOUR) / HOUR);
  const format = new Intl.DateTimeFormat("ja-JP", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
  return (
    <>
      <p className={styles.period}>
        {format.format(epoch * 1000)} から 1 時間の取引の平均
      </p>
      {hours >= STALE_HOURS && (
        <p className={styles.stale}>データの更新が {hours} 時間止まっています。今の相場とは違うかもしれません。</p>
      )}
    </>
  );
}

function summary(same: boolean, direct: boolean, detours: number): string {
  if (same) return "渡す通貨と受け取る通貨に、別のものを選んでください。";
  if (detours > 0 && direct) return `直接より多く受け取れそうなルートが ${detours} 件あります。`;
  if (detours > 0) return "直接の取引は見つかりませんでした。経由するルートを表示しています。";
  if (direct) return "直接交換より 1% 以上多く受け取れるルートは見つかりませんでした。";
  return "ルートが見つかりませんでした。取引額の基準を下げるか、経由する通貨を増やすと、見つかることがあります。";
}
