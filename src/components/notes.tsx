import styles from "./notes.module.css";

/** 計算の前提・出典・免責。 */
export function Notes() {
  return (
    <footer className={styles.notes}>
      <section aria-labelledby="limits-title">
        <h2 id="limits-title">使う前に</h2>
        <p>
          表示しているのは、過去 1 時間に成立した取引の平均です。今そのレートで交換できるとは限りません。手数料のゴールドは表示しますが、ほかと比べた損得には入れていません。注文が成立するまでの待ち時間も考えていません。交換する前に、ゲーム内で各ペアのレートを確かめてください。
        </p>
      </section>
      <section aria-labelledby="source-title">
        <h2 id="source-title">データの出典</h2>
        <p>
          <a href="https://poe2scout.com">POE2 Scout</a> の公開 API と、Grinding Gear Games が公開している取引履歴から 1 時間ごとに取得し、加工しています。手数料は <a href="https://poe2db.tw/Currency_Exchange">PoE2DB</a>（2026 年 12 月 23 日時点）の値です。
        </p>
        <p lang="en">This product isn&apos;t affiliated with or endorsed by Grinding Gear Games in any way.</p>
        <p>個人が作成した非公式のツールで、Grinding Gear Games 、POE2 Scout、PoE2DB とは関係ありません。</p>
        <p>
          <a href="https://github.com/kanekingnu/poe2-currency-optimizer">ソースコード（GitHub）</a>
        </p>
      </section>
    </footer>
  );
}
