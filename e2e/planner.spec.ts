import { expect, test, type Page } from "@playwright/test";

const NOW = new Date("2026-12-24T12:30:00Z");
const EPOCH = Date.parse("2026-12-24T11:00:00Z") / 1000;

// 相場は毎時変わるので、固定のデータで確かめる。
const FIXTURE = {
  version: 2,
  leagues: [
    {
      name: "Test League",
      epoch: EPOCH,
      currencies: [["Divine Orb", "currency"], ["Exalted Orb", "currency"], ["Chaos Orb", "currency"], ["Vaal Orb", "currency"], ["Gemcutter's Prism", "currency"]],
      pairs: [
        [0, 1, 5000, 1_450_000, 1_450_000],
        [0, 2, 4000, 100_000, 1_200_000],
        [2, 1, 90_000, 1_080_000, 1_080_000],
        [3, 1, 24_000, 134_000, 134_000],
        [3, 2, 75_000, 35_200, 430_000],
        [4, 2, 38_000, 8300, 101_000],
        [4, 1, 14_600, 49_700, 49_700],
        [3, 4, 20, 30, 100],
      ],
      loops: [
        // Exalted → Gemcutter's Prism → Chaos → Exalted
        { path: [1, 4, 2], rates: [0.34, 0.3, 12], supply: [500_000, 100_000, 90_000], low: 0.15, median: 0.2, samples: 22, wins: 20 },
        // 受け取る Divine Orb が 1 個単位なので、元手が少ないと回らない
        { path: [0, 1, 4], rates: [290, 0.34, 0.012], supply: [50_000, 500_000, 100_000], low: 0.12, median: 0.18, samples: 22, wins: 21 },
      ],
    },
    { name: "HC Test League", epoch: EPOCH, currencies: [["Divine Orb", "currency"], ["Exalted Orb", "currency"]], pairs: [[0, 1, 600, 72_000, 72_000]], loops: [] },
  ],
};

async function open(page: Page, now = NOW) {
  await page.clock.setFixedTime(now);
  await page.route("**/data/rates.json", (route) => route.fulfill({ json: FIXTURE }));
  await page.goto("./");
}
const routes = (page: Page) => page.getByRole("heading", { level: 3 });

async function choose(page: Page, label: string, query: string, name: string, after = name) {
  const box = page.getByRole("combobox", { name: label });
  await box.click();
  await box.fill(query);
  await page.getByRole("option", { name }).click();
  await expect(box).toHaveValue(after);
}

test("最初の表示で、直接交換と経由ルートを比べられる", async ({ page }) => {
  await open(page);
  // 直接は 290、Chaos 経由は 25 × 12 = 300
  await expect(routes(page)).toHaveText([/経由 1 回.*約 300 Exalted Orb.*直接より \+3\.4%/, /直接交換.*約 290 Exalted Orb/]);
  await expect(page.getByText("12月24日 20:00 から 1 時間の取引の平均")).toBeVisible();
  await expect(page.getByText("止まっています")).toHaveCount(0);
});

test("すべての通貨を経由に使え、差が大きすぎれば注意を出す", async ({ page }) => {
  await open(page);
  await expect(page.getByText("差が大きいルートです。")).toHaveCount(0);
  await page.getByRole("combobox", { name: "経由する通貨" }).selectOption("all");
  // Chaos と Gemcutter's 経由は 25 × (38000 ÷ 8300) × (49700 ÷ 14600) = 389.6
  await expect(routes(page).first()).toHaveText(/経由 2 回.*約 389\.6 Exalted Orb.*直接より \+34\.4%/);
  await expect(page.getByText("差が大きいルートです。")).toHaveCount(1);
});

test("通貨を検索して選び、数量を変え、入れ替えられる", async ({ page }) => {
  await open(page);
  await choose(page, "渡す通貨", "vaal", "Vaal Orb");
  await page.getByRole("textbox", { name: "渡す数量" }).fill("１００");
  await expect(routes(page).last()).toContainText("約 558.3 Exalted Orb");

  await page.getByRole("button", { name: "入れ替える" }).click();
  await expect(page.getByRole("heading", { name: "Exalted Orb → Vaal Orb" })).toBeVisible();

  await page.getByRole("textbox", { name: "渡す数量" }).fill("0");
  await expect(page.getByText("0 より大きい数を入れてください。")).toBeVisible();
  await expect(routes(page)).toHaveCount(0);
});

test("キーボードだけで通貨を選べる", async ({ page }) => {
  await open(page);
  const box = page.getByRole("combobox", { name: "渡す通貨" });
  await box.focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("option", { name: "Chaos Orb" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(box).toHaveValue("Chaos Orb");
  await page.keyboard.type("zzz");
  await expect(page.getByText("見つかりません。")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(box).toHaveValue("Chaos Orb");
});

test("取引が少ないペアと、市場に対して大きい数量を知らせる", async ({ page }) => {
  await open(page);
  await choose(page, "渡す通貨", "vaal", "Vaal Orb");
  await choose(page, "受け取る通貨", "gem", "Gemcutter's Prism");
  await expect(page.getByText("取引が少ないペアです。")).toBeVisible();
  await page.getByRole("textbox", { name: "渡す数量" }).fill("100000");
  await expect(page.getByText("1 割を超えています").first()).toBeVisible();
});

test("リーグを変えると、そのリーグの相場になる", async ({ page }) => {
  await open(page);
  await page.getByRole("combobox", { name: "リーグ" }).selectOption("HC Test League");
  await expect(routes(page)).toHaveText([/直接交換.*約 120 Exalted Orb/]);
  await expect(page.getByText("1% 以上多く受け取れるルートは見つかりませんでした")).toBeVisible();
});

test("手数料をゴールドで表示し、わからなければ不明と書く", async ({ page }) => {
  await open(page);
  // Chaos 25 個 × 160 + Exalted 300 個 × 120、直接は 290 個 × 120
  await expect(page.getByText("手数料 約 40,000 ゴールド")).toBeVisible();
  await expect(page.getByText("手数料 約 34,800 ゴールド")).toBeVisible();
});

test("持ち物と目標から、手数料つきで増やし方を出し、入力を覚えている", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "目標まで増やす" }).click();
  await expect(page.getByRole("heading", { name: "今の合計 約 1 Divine" })).toBeVisible();
  await expect(page.getByText(/届きそうな方法が \d 件あります/)).toBeVisible();
  const card = page.getByRole("listitem").filter({ hasText: "Chaos Orb → Exalted Orb → Gemcutter's Prism → Chaos Orb" });
  await expect(card).toContainText(/手数料の合計約 [\d,]+ ゴールド/);
  await expect(card).toContainText("22 回のうち 20 回で増えました");
  await card.getByText("最初の 1 周の手順").click();
  await expect(card.getByText("Divine Orb 1 個 → Chaos Orb 25 個")).toBeVisible();

  await page.getByRole("textbox", { name: "使えるゴールド" }).fill("1000");
  await expect(card).toContainText("足りません");
  await page.getByRole("textbox", { name: "Exalted Orb" }).fill("２９０");
  await expect(page.getByRole("heading", { name: "今の合計 約 2 Divine" })).toBeVisible();
  await expect(page.getByText("もう目標に届いています。")).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: "目標まで増やす" }).click();
  await expect(page.getByRole("textbox", { name: "Exalted Orb" })).toHaveValue("２９０");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("textbox", { name: "Exalted Orb" }).fill("");
  await expect(card).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("goal.png"), fullPage: true });
});

test("高価な通貨を足したり外したりでき、届かない目標ならそう伝える", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "目標まで増やす" }).click();
  await page.getByText("高価なものを足す").click();
  await choose(page, "ほかの通貨", "vaal", "Vaal Orb", "");
  await expect(page.getByRole("textbox", { name: "Vaal Orb" })).toHaveValue("1");
  await page.getByRole("button", { name: "Vaal Orbを外す" }).click();
  await expect(page.getByRole("textbox", { name: "Vaal Orb" })).toHaveCount(0);

  await page.getByRole("textbox", { name: "目標（Divine Orb 換算）" }).fill("1000000");
  await expect(page.getByText("50 周以内に届く方法は見つかりませんでした")).toBeVisible();
  await page.getByRole("textbox", { name: "Chaos Orb" }).fill("1.5");
  await expect(page.getByText("個数は 0 以上の整数で入れてください。")).toBeVisible();
});

test("増える交換がないリーグでは、そう伝える", async ({ page }) => {
  await open(page);
  await page.getByRole("combobox", { name: "リーグ" }).selectOption("HC Test League");
  await page.getByRole("button", { name: "目標まで増やす" }).click();
  await expect(page.getByText("続けて増える交換が見つかっていません")).toBeVisible();
});

test("データが古いと知らせる", async ({ page }) => {
  await open(page, new Date("2026-12-24T22:30:00Z"));
  await expect(page.getByText("データの更新が 10 時間止まっています。")).toBeVisible();
});

test("読み込めなければ、やり直せる", async ({ page }) => {
  await page.route("**/data/rates.json", (route) => route.fulfill({ status: 500 }));
  await page.goto("./");
  const retry = page.getByRole("button", { name: "もう一度読み込む" });
  await expect(retry).toBeVisible();
  await page.route("**/data/rates.json", (route) => route.fulfill({ json: FIXTURE }));
  await retry.click();
  await expect(routes(page).first()).toBeVisible();
});

test("横にはみ出さない", async ({ page }) => {
  await open(page);
  await expect(routes(page).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath("page.png"), fullPage: true });
});
