import { formatAmount, formatGain, formatRate } from "@/domain/format";
import type { Currency } from "@/domain/market";
import { exceedsMarket, MIN_UNITS, SUSPICIOUS_GAIN, type Route } from "@/domain/routes";
import styles from "./route-card.module.css";

type Props = { route: Route; currencies: Currency[]; amount: number; minVolume: number };

/** 1 つのルートを、駅と路線のように縦に並べて見せる。 */
export function RouteCard({ route, currencies, amount, minVolume }: Props) {
  const name = (id: number) => currencies[id]?.name ?? "";
  const first = route.steps[0]!;
  const last = route.steps.at(-1)!;
  const direct = route.steps.length === 1;
  const thin = route.steps.some((s) => s.volume < minVolume || s.given < MIN_UNITS || s.received < MIN_UNITS);

  // 各駅での個数。前の駅の個数にレートを掛けていく。
  const amounts = route.steps.reduce<number[]>((list, s) => [...list, list.at(-1)! * s.rate], [amount]);

  return (
    <li className={direct ? `${styles.card} ${styles.direct}` : styles.card}>
      <h3>
        <span>{direct ? "直接交換" : `経由 ${route.steps.length - 1} 回`}</span>
        <strong>
          約 {formatAmount(amount * route.rate)} <small>{name(last.to)}</small>
        </strong>
        {!direct && route.gain !== null && <em>直接より {formatGain(route.gain)}</em>}
      </h3>
      <ol className={styles.line}>
        <li>
          <b>{name(first.from)}</b> <span>{formatAmount(amount)} 個</span>
        </li>
        {route.steps.map((step, i) => (
          <li key={step.to}>
            <p className={styles.leg}>
              {formatRate(step.rate, name(step.from), name(step.to))}
              <span>1 時間の取引額 約 {formatAmount(step.volume)} Exalted</span>
            </p>
            <b>{name(step.to)}</b> <span>約 {formatAmount(amounts[i + 1]!)} 個</span>
          </li>
        ))}
      </ol>
      {route.gain !== null && route.gain > SUSPICIOUS_GAIN && (
        <p className={styles.warning}>差が大きすぎます。相場の急な動きなどで、平均がゆがんでいるおそれがあります。</p>
      )}
      {thin && <p className={styles.warning}>取引が少ないペアです。レートは参考程度に見てください。</p>}
      {exceedsMarket(route, amount) && (
        <p className={styles.warning}>数量が 1 時間の取引の 1 割を超えています。このレートでは交換しきれないかもしれません。</p>
      )}
    </li>
  );
}
