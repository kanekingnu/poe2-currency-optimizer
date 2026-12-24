import { expect, test } from "vitest";
import { formatAmount, formatGain, formatRate, parseAmount } from "./format";

test("数量は有効数字 4 桁ほどで表す", () => {
  expect(formatAmount(1.5)).toBe("1.5");
  expect(formatAmount(289.483)).toBe("289.5");
  expect(formatAmount(12345.6)).toBe("12,346");
  expect(formatAmount(0.0034512)).toBe("0.003451");
  expect(formatAmount(0.00000001)).toBe("0.0001未満");
});

test("レートは 1 以上になる向きで書く", () => {
  expect(formatRate(289.48, "Divine", "Exalted")).toBe("Divine 1 : 289.5 Exalted");
  expect(formatRate(1 / 289.48, "Exalted", "Divine")).toBe("Exalted 289.5 : 1 Divine");
  expect(formatGain(0.1306)).toBe("+13.1%");
});

test("数量の入力は全角とカンマを受け付け、正の数だけを通す", () => {
  expect(parseAmount("１，０００")).toBe(1000);
  expect(parseAmount(" 2.5 ")).toBe(2.5);
  for (const bad of ["", "0", "-1", "abc", "1e5", "9999999999"]) expect(parseAmount(bad)).toBeNull();
});
