/**
 * 公開中のデータより新しい集計があるか。
 * 公開中のデータを読めないときは、作り直せば直るかもしれないので true にする。
 */
export function needsUpdate(published: unknown, latestEpochs: number[]): boolean {
  const leagues = (published as { leagues?: { epoch?: unknown }[] } | null)?.leagues;
  if (!Array.isArray(leagues)) return true;
  const epochs = leagues.map((l) => l?.epoch).filter((e) => typeof e === "number");
  return epochs.length === 0 || Math.max(...latestEpochs) > Math.max(...epochs);
}
