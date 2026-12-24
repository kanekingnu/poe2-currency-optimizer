import type { Metadata, Viewport } from "next";
import "./globals.css";

const title = "POE2 通貨 乗換案内｜割安な交換ルートを探す";
const description =
  "Path of Exile 2 の通貨交換で、直接交換するより多く受け取れそうな経由ルートを、直近 1 時間の取引から探します。登録は不要です。";

export const metadata: Metadata = {
  title,
  description,
  openGraph: {
    type: "website",
    locale: "ja_JP",
    siteName: "POE2 通貨 乗換案内",
    title,
    description,
    url: "https://kanekingnu.github.io/poe2-currency-optimizer/",
  },
};

export const viewport: Viewport = { themeColor: "#12343b" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
