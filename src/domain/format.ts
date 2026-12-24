/** 有効数字 4 桁ほどで表す。平均値なので、それより細かい桁に意味はない。 */
export function formatAmount(value: number): string {
  if (value >= 1000) return Math.round(value).toLocaleString("ja-JP");
  if (value > 0 && value < 0.0001) return "0.0001未満";
  return Number(value.toPrecision(4)).toLocaleString("ja-JP", { maximumFractionDigits: 8 });
}

/** 「0.003 個」では分かりにくいので、1 以上になる向きで書く。 */
export function formatRate(rate: number, from: string, to: string): string {
  return rate >= 1 ? `${from} 1 : ${formatAmount(rate)} ${to}` : `${from} ${formatAmount(1 / rate)} : 1 ${to}`;
}

export function formatGain(gain: number): string {
  return `+${(gain * 100).toFixed(1)}%`;
}

/** 数量の入力。全角やカンマも受け付け、正の数でなければ null。 */
export function parseAmount(text: string): number | null {
  const normalized = text.normalize("NFKC").replace(/,/g, "").trim();
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  const value = Number(normalized);
  return value > 0 && value <= 1e9 ? value : null;
}
