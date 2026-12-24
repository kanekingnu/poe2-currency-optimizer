// 検証用。公式の取引履歴（1 時間ごと）で、割安に見えたルートが次の時間にも得だったかを調べる。
const HOURS = 72;
const LEAGUE = "Conquerors of Wraeclast";
const UA = "poe2-currency-optimizer/0.2 (contact: https://github.com/kanekingnu/poe2-currency-optimizer/issues)";
const EX = "Metadata/Items/Currency/CurrencyAddModToRare";
type M = { league: string; market_id: string; volume_traded: Record<string, number>; lowest_ratio: Record<string, number>; highest_ratio: Record<string, number> };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const end = Math.floor(Date.now() / 3600_000) * 3600 - 3600;
const hours: Map<string, M>[] = [];
let sample = 0;
for (let i = HOURS; i >= 1; i--) {
  const epoch = end - i * 3600;
  const res = await fetch(`https://web.poecdn.com/api/currency-exchange/poe2/${epoch}`, { headers: { "User-Agent": UA } });
  if (!res.ok) { console.log("HTTP", res.status, epoch, res.headers.get("retry-after")); if (res.status === 429) await sleep(60_000); hours.push(new Map()); continue; }
  const json = (await res.json()) as { next_change_id: number; markets: M[] };
  const ms = json.markets.filter((m) => m.league === LEAGUE);
  if (sample++ === 0) console.log("sample", JSON.stringify(ms.find((m) => m.market_id.includes("CurrencyAddModToRare")) ?? ms[0]), "leagues", [...new Set(json.markets.map((m) => m.league))].join(" / "));
  hours.push(new Map(ms.map((m) => [m.market_id, m])));
  await sleep(1200);
}
console.log("hours", hours.length, "pairs/hour", hours.map((h) => h.size).filter((_, i) => i % 6 === 0).join(","));

type Edge = { rate: number; give: number; get: number };
const book = hours.map((h) => {
  const g = new Map<string, Map<string, Edge>>();
  const add = (a: string, b: string, va: number, vb: number) => { if (!g.has(a)) g.set(a, new Map()); g.get(a)!.set(b, { rate: vb / va, give: va, get: vb }); };
  for (const m of h.values()) {
    const [a, b] = m.market_id.split("|") as [string, string];
    const va = m.volume_traded[a] ?? 0, vb = m.volume_traded[b] ?? 0;
    if (va > 0 && vb > 0) { add(a, b, va, vb); add(b, a, vb, va); }
  }
  return g;
});
const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) * p)]! : NaN; };
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const show = (xs: number[]) => `n=${xs.length} 10%点 ${pct(q(xs, 0.1))} 中央値 ${pct(q(xs, 0.5))} 90%点 ${pct(q(xs, 0.9))} プラス ${pct(xs.filter((x) => x > 0).length / xs.length)}`;
// Divine と Chaos の ID は、Exalted との取引額が多く、価格が合うものとして確かめる
const ids = new Set(book.flatMap((g) => [...g.keys()]));
const pick = (re: RegExp) => [...ids].filter((i) => re.test(i));
console.log("candidates", pick(/CurrencyModValues|CurrencyRerollRare$|CurrencyAddModToRare$/));
const DIV = pick(/CurrencyModValues$/)[0]!, CH = pick(/CurrencyRerollRare$/)[0]!;
const r = (t: number, a: string, b: string) => book[t]?.get(a)?.get(b)?.rate ?? NaN;
const T = [...book.keys()];
console.log("Divine/Ex", T.filter((t) => t % 6 === 0).map((t) => r(t, DIV, EX)?.toFixed(0)).join(","), "Chaos/Ex", T.filter((t) => t % 6 === 0).map((t) => r(t, CH, EX)?.toFixed(1)).join(","));
const ok = (xs: number[]) => xs.filter(Number.isFinite);
console.log("主要3周 Div→Ch→Ex→Div 同時刻", show(ok(T.map((t) => r(t, DIV, CH) * r(t, CH, EX) * r(t, EX, DIV) - 1))));
console.log("主要3周 逆回り 同時刻", show(ok(T.map((t) => r(t, DIV, EX) * r(t, EX, CH) * r(t, CH, DIV) - 1))));
const hubs = [EX, DIV, CH];
const exv = (t: number, h: string) => (h === EX ? 1 : r(t, h, EX));
for (const minVol of [10_000, 100_000, 500_000]) {
  const seen: number[] = [], next: number[] = [], later: number[] = [], any: number[] = [], perDivHours: number[] = [];
  for (const t of T) {
    const c: { x: string; a: string; b: string; g: number }[] = [];
    for (const [x, m] of book[t]!) {
      if (hubs.includes(x)) continue;
      for (const a of hubs) for (const b of hubs) {
        if (a === b) continue;
        const buy = book[t]!.get(a)?.get(x), sell = m.get(b);
        if (!buy || !sell || Math.min(buy.get, sell.give) < 50) continue;
        if (Math.min(buy.give * exv(t, a), sell.get * exv(t, b)) < minVol) continue;
        c.push({ x, a, b, g: buy.rate * sell.rate * r(t, b, a) - 1 });
      }
    }
    c.sort((p, s) => s.g - p.g);
    for (const o of c.slice(0, 10)) {
      const n = r(t + 1, o.a, o.x) * r(t + 1, o.x, o.b) * r(t + 1, o.b, o.a) - 1;
      const l = r(t + 1, o.a, o.x) * r(t + 2, o.x, o.b) * r(t + 3, o.b, o.a) - 1;
      if (Number.isFinite(l) && Number.isFinite(n)) { seen.push(o.g); next.push(n); later.push(l); }
    }
    for (const o of c) { const l = r(t + 1, o.a, o.x) * r(t + 2, o.x, o.b) * r(t + 3, o.b, o.a) - 1; if (Number.isFinite(l)) any.push(l); }
    perDivHours.push(c.length);
  }
  console.log(`--- 取引額 ${minVol} 以上。各時間の上位 10 件（候補 ${q(perDivHours, 0.5)} 件/時）`);
  console.log("  見えた差          ", show(seen));
  console.log("  次の時間にも残る差", show(next));
  console.log("  1時間ずつ順に交換 ", show(later));
  console.log("  全候補を順に交換  ", show(any));
}

// 品名は POE2 Scout から取る
const j = async (u: string) => (await fetch(u, { headers: { "User-Agent": UA } })).json();
const pairsNow = (await j(`https://api.poe2scout.com/poe2/Leagues/${encodeURIComponent(LEAGUE)}/SnapshotPairs`)) as any[];
const nm = new Map<string, string>();
for (const p of pairsNow) for (const c of [p.CurrencyOne, p.CurrencyTwo]) nm.set(c.BaseItemTypeId, c.Text);
const HN: Record<string, string> = { [EX]: "Ex", [DIV]: "Div", [CH]: "Ch" };
// どの受け取り方に差が出るか。全品目を a で買い b で売って a に戻す
for (const a of hubs) for (const b of hubs) if (a !== b) {
  const xs: number[] = [];
  for (const t of T) for (const [x, m] of book[t]!) { if (hubs.includes(x)) continue; const buy = book[t]!.get(a)?.get(x), sell = m.get(b); if (!buy || !sell || Math.min(buy.get, sell.give) < 50 || Math.min(buy.give * exv(t, a), sell.get * exv(t, b)) < 100_000) continue; const l = r(t + 1, a, x) * r(t + 2, x, b) * r(t + 3, b, a) - 1; if (Number.isFinite(l)) xs.push(l); }
  console.log(`${HN[a]} で買い ${HN[b]} で売る`, show(xs));
}
// 72 時間を通して安定しているルート（前半で選び、後半で確かめる）
const half = Math.floor(T.length / 2);
type R = { key: string; first: number[]; second: number[]; vol: number[]; per: number };
const all = new Map<string, R>();
for (const t of T) for (const [x, m] of book[t]!) { if (hubs.includes(x)) continue; for (const a of hubs) for (const b of hubs) { if (a === b) continue;
  const buy = book[t]!.get(a)?.get(x), sell = m.get(b); if (!buy || !sell) continue;
  const l = r(t, a, x) * r(t + 1, x, b) * r(t + 2, b, a) - 1; if (!Number.isFinite(l)) continue;
  const key = `${nm.get(x) ?? x} [${HN[a]}→品→${HN[b]}→${HN[a]}]`; let o = all.get(key); if (!o) all.set(key, (o = { key, first: [], second: [], vol: [], per: 0 }));
  (t < half ? o.first : o.second).push(l); o.vol.push(Math.min(buy.give * exv(t, a), sell.get * exv(t, b)) / exv(t, DIV)); o.per = r(t, DIV, a === DIV ? x : a) ; } }
const steady = [...all.values()].filter((o) => o.first.length > 25 && o.second.length > 25 && q(o.vol, 0.25) > 300);
steady.sort((p, s) => q(s.first, 0.25) - q(p.first, 0.25));
console.log("安定ルート", steady.length);
for (const o of steady.slice(0, 25)) console.log(`  ${o.key} 前半 25%点 ${pct(q(o.first, 0.25))} 中央 ${pct(q(o.first, 0.5))} / 後半 25%点 ${pct(q(o.second, 0.25))} 中央 ${pct(q(o.second, 0.5))} 取引額 ${q(o.vol, 0.5).toFixed(0)} Div/時`);
