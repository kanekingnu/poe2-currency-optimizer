import { Planner } from "@/components/planner";
import { Notes } from "@/components/notes";
import styles from "./page.module.css";

export default function Page() {
  return (
    <>
      <header className={styles.header}>
        <div className={styles.inner}>
          <h1>POE2 通貨 乗換案内</h1>
          <p>Path of Exile 2 の通貨交換で、直接より多く受け取れそうな経由ルートを探します。</p>
        </div>
      </header>
      <main className={styles.inner}>
        <Planner dataUrl={`${process.env.NEXT_PUBLIC_BASE_PATH}/data/rates.json`} />
      </main>
      <Notes />
    </>
  );
}
