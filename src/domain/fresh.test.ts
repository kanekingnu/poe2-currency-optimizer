import { expect, test } from "vitest";
import { needsUpdate } from "./fresh";

test("公開中より新しい集計があるときだけ更新する", () => {
  const published = { leagues: [{ epoch: 7200 }, { epoch: 3600 }] };
  expect(needsUpdate(published, [7200, 7200])).toBe(false);
  // 新しいリーグが始まり、前のリーグの集計が止まった場合も含む
  expect(needsUpdate(published, [3600, 10_800])).toBe(true);
});

test("公開中のデータを読めなければ更新する", () => {
  for (const broken of [null, {}, { leagues: [] }, { leagues: [{}] }]) expect(needsUpdate(broken, [3600])).toBe(true);
});
