import type { Metadata } from "next";
import { Noto_Sans_TC, Noto_Serif_TC } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SITE_URL } from "@/lib/site";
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

const DESCRIPTION = "每日台灣主題問答，答案越小眾，走得越深。";

// og:image and twitter:image come from app/opengraph-image.tsx; metadataBase makes their URLs absolute
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "小眾生存指南",
  description: DESCRIPTION,
  openGraph: {
    title: "小眾生存指南",
    description: DESCRIPTION,
    url: "/",
    siteName: "小眾生存指南",
    locale: "zh_TW",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "小眾生存指南",
    description: DESCRIPTION,
  },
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
