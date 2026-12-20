import type { Metadata } from "next";
import { Noto_Sans_TC, Noto_Serif_TC } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

// CJK fonts are large: no preload, the browser fetches only the subsets the page uses
const sans = Noto_Sans_TC({
  weight: ["400", "500", "700"],
  variable: "--font-noto-sans",
  preload: false,
  display: "swap",
});
const serif = Noto_Serif_TC({
  weight: ["500", "700"],
  variable: "--font-noto-serif",
  preload: false,
  display: "swap",
});

export const metadata: Metadata = {
  title: "小眾生存指南",
  description: "每日台灣主題問答，答案越小眾，走得越深。",
};

/**
 * The root layout: fonts, tokens and the analytics script.
 * @param children - The page.
 */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-Hant-TW" className={`${sans.variable} ${serif.variable}`}>
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
