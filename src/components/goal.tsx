"use client";

import { useMemo, useState } from "react";
import { formatAmount, formatGain, parseAmount } from "@/domain/format";
import type { League } from "@/domain/market";
import { findPlans, MAX_LAPS, totalValue, type Plan } from "@/domain/plan";
import { HUBS } from "@/domain/routes";
import { idOf, priceInDivine } from "@/domain/value";
import { CurrencyPicker } from "./currency-picker";
import styles from "./goal.module.css";
import form from "./planner.module.css";

const BASIC = ["Divine Orb", "Chaos Orb", "Exalted Orb"];
/** 1 個の価値が高く、入力する意味の大きいもの */
const VALUABLE = ["Mirror of Kalandra", "Hinekora's Lock", "Fracturing Orb", "Perfect Chaos Orb", "Perfect Exalted Orb", "Perfect Jeweller's Orb", "Orb of Annulment"];
const SHOWN = 5;

type Input = { counts: Record<string, string>; target: string; gold: string };
const EMPTY: Input = { counts: { "Divine Orb": "1" }, target: "2", gold: "" };
const storageKey = (league: string) => `poe2-goal:${league}`;

/** 保存した内容を読む。使えない環境や壊れた内容なら、初期値で始める。 */
function load(league: string): Input {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(league)) ?? "null") as Partial<Input> | null;
    if (!saved || typeof saved.counts !== "object" || saved.counts === null) return EMPTY;
    const counts = Object.fromEntries(Object.entries(saved.counts).filter(([, v]) => typeof v === "string"));
    return { counts, target: String(saved.target ?? ""), gold: String(saved.gold ?? "") };
  } catch {
    return EMPTY;
  }
}

export function Goal({ league }: { league: League }) {
  // この部品はデータの取得後にブラウザでだけ描画されるので、ここで localStorage を読める。
  const [input, setInput] = useState(() => load(league.name));
  const [order, setOrder] = useState<"trades" | "gold">("trades");

  const change = (next: Input) => {
    setInput(next);
    try {
      localStorage.setItem(storageKey(league.name), JSON.stringify(next));
    } catch {
      // 保存できなくても、この画面での計算はできる。
    }
  };
  const setCount = (name: string, count: string) => change({ ...input, counts: { ...input.counts, [name]: count } });
  const remove = (name: string) => change({ ...input, counts: Object.fromEntries(Object.entries(input.counts).filter(([n]) => n !== name)) });

  const extras = Object.keys(input.counts).filter((n) => !BASIC.includes(n));
  const available = useMemo(() => [...league.currencies].sort((a, b) => a.name.localeCompare(b.name, "en")), [league]);
  const invalid = Object.entries(input.counts).filter(([, v]) => !isCount(v)).map(([n]) => n);

  const holdings = useMemo(() => {
    const map = new Map<number, number>();
    for (const [name, text] of Object.entries(input.counts)) {
      const id = idOf(league, name);
      const count = parseAmount(text);
      if (id >= 0 && count !== null && Number.isInteger(count)) map.set(id, count);
    }
    return map;
  }, [league, input.counts]);
  const { total, unknown } = totalValue(league, holdings);
  const target = parseAmount(input.target);
  const gold = parseAmount(input.gold);
  const plans = useMemo(() => (target !== null && target > total ? findPlans(league, holdings, target) : []), [league, holdings, target, total]);
  const sorted = order === "gold" ? [...plans].sort((a, b) => a.gold - b.gold) : plans;
  const capital = [...holdings.keys()].some((id) => HUBS.includes(league.currencies[id]!.name));

  const row = (name: string) => (
    <div key={name} className={styles.row}>
      <label>
        <span>{name}</span>
        <input inputMode="numeric" value={input.counts[name] ?? ""} placeholder="0" aria-invalid={invalid.includes(name)} onChange={(e) => setCount(name, e.target.value)} />
      </label>
      {!BASIC.includes(name) && (
        <button type="button" onClick={() => remove(name)} aria-label={`${name}を外す`}>
          外す
        </button>
      )}
    </div>
  );

  return (
    <div className={form.layout}>
      <section aria-label="持っている通貨と目標" className={form.form}>
        <h2 className={styles.heading}>持っている数</h2>
        {[...BASIC, ...extras].map(row)}
        {invalid.length > 0 && <p className={form.invalid}>個数は 0 以上の整数で入れてください。</p>}
        <details className={styles.more}>
          <summary>高価なものを足す</summary>
          <ul>
            {VALUABLE.filter((n) => !(n in input.counts) && idOf(league, n) >= 0).map((n) => (
              <li key={n}>
                <button type="button" onClick={() => setCount(n, "1")}>
                  {n} <small>約 {formatAmount(priceInDivine(league, idOf(league, n)) ?? 0)} Divine</small>
                </button>
              </li>
            ))}
          </ul>
          <CurrencyPicker label="ほかの通貨" currencies={available} value={null} onChange={(c) => !(c.name in input.counts) && setCount(c.name, "1")} />
        </details>
        <label>
          目標（Divine Orb 換算）
          <input inputMode="decimal" value={input.target} aria-invalid={target === null} onChange={(e) => change({ ...input, target: e.target.value })} />
        </label>
        <label>
          使えるゴールド
          <input inputMode="numeric" value={input.gold} placeholder="入れなくてもよい" onChange={(e) => change({ ...input, gold: e.target.value })} />
        </label>
        <p className={styles.saved}>入力はこのブラウザにだけ保存されます。</p>
      </section>

      <section aria-labelledby="goal-title">
        <h2 id="goal-title" className={form.title}>
          今の合計 約 {formatAmount(total)} Divine
        </h2>
        {unknown.length > 0 && <p className={styles.saved}>{unknown.map((id) => league.currencies[id]!.name).join("、")} は値段がわからず、合計に入っていません。</p>}
        <p role="status" className={form.summary}>
          {message({ target, total, capital, plans: plans.length, loops: league.loops.length })}
        </p>
        {plans.length > 0 && (
          <>
            <label className={styles.order}>
              並び順
              <select value={order} onChange={(e) => setOrder(e.target.value === "gold" ? "gold" : "trades")}>
                <option value="trades">交換が少ない順</option>
                <option value="gold">ゴールドが少ない順</option>
              </select>
            </label>
            <ol className={form.routes}>
              {sorted.slice(0, SHOWN).map((plan) => (
                <PlanCard key={plan.loop.path.join("-")} plan={plan} league={league} gold={gold} />
              ))}
            </ol>
            <p className={styles.caution}>
              過去 24 時間の取引の平均で試した計算です。同じ値で注文が成立するとは限らず、相場が動けば減ることもあります。まず 1 周だけ試し、ゲームに表示される手数料とレートを確かめてください。
            </p>
          </>
        )}
      </section>
    </div>
  );
}

function PlanCard({ plan, league, gold }: { plan: Plan; league: League; gold: number | null }) {
  const name = (id: number) => league.currencies[id]!.name;
  const { loop } = plan;
  return (
    <li className={styles.card}>
      <h3>{[...plan.path, plan.path[0]!].map(name).join(" → ")}</h3>
      <dl>
        <div>
          <dt>手数料の合計</dt>
          <dd>約 {formatAmount(plan.gold)} ゴールド</dd>
        </div>
        <div>
          <dt>交換</dt>
          <dd>
            {plan.trades} 回（{plan.laps} 周）
          </dd>
        </div>
        <div>
          <dt>1 周の増え方</dt>
          <dd>
            {formatGain(loop.low)} <small>控えめな見積もり</small>
          </dd>
        </div>
      </dl>
      <p>
        過去 24 時間で試すと、{loop.samples} 回のうち {loop.wins} 回で増えました（中央値 {formatGain(loop.median)}）。
      </p>
      {gold !== null && plan.gold > gold && <p className={styles.short}>ゴールドが約 {formatAmount(plan.gold - gold)} 足りません。</p>}
      <details>
        <summary>最初の 1 周の手順</summary>
        <ol>
          {plan.first.map((t, i) => (
            <li key={i}>
              {name(t.from)} {formatCount(t.give)} 個 → {name(t.to)} {formatCount(t.get)} 個
            </li>
          ))}
        </ol>
      </details>
    </li>
  );
}

const formatCount = (n: number) => n.toLocaleString("ja-JP");

function isCount(text: string): boolean {
  const normalized = text.normalize("NFKC").replace(/,/g, "").trim();
  return normalized === "" || /^\d{1,9}$/.test(normalized);
}

function message({ target, total, capital, plans, loops }: { target: number | null; total: number; capital: boolean; plans: number; loops: number }): string {
  if (target === null) return "目標に、0 より大きい数を入れてください。";
  if (total >= target) return "もう目標に届いています。";
  const rest = `目標まで あと 約 ${formatAmount(target - total)} Divine。`;
  if (loops === 0) return `${rest}このリーグでは、十分な取引があり、続けて増える交換が見つかっていません。`;
  if (!capital) return `${rest}増やす元手として、Divine・Chaos・Exalted のどれかを入れてください。`;
  if (plans === 0) return `${rest}${MAX_LAPS} 周以内に届く方法は見つかりませんでした。目標を下げるか、元手を増やすと見つかることがあります。`;
  return `${rest}届きそうな方法が ${plans} 件あります。`;
}
