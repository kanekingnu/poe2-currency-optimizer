export const API = "https://api.poe2scout.com/poe2/Leagues";

// 継続して使う場合は連絡先を入れるよう、POE2 Scout の README で求められている。
const USER_AGENT = "poe2-currency-optimizer/0.3 (contact: https://github.com/kanekingnu/poe2-currency-optimizer/issues)";
const ATTEMPTS = 3;
export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function getJson(url: string): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(60_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (error) {
      if (attempt === ATTEMPTS) throw new Error(`${url} を取得できませんでした`, { cause: error });
      await sleep(attempt * 10_000);
    }
  }
}
