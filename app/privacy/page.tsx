import type { Metadata } from "next";
import Link from "next/link";
import Header from "@/components/Header";

export const metadata: Metadata = {
  title: "隱私說明 · 小眾生存指南",
  description: "小眾生存指南記下哪些資料、保存多久。",
};

/** One section of the page: what is kept, then why and for how long. */
type Item = { title: string; body: string };

// Every claim here must match the code: lib/player.ts (cookie), lib/keys.ts (TTL),
// app/api/guess (misses, counts, rate limit), lib/progress.ts (localStorage), app/layout.tsx (analytics).
const ITEMS: Item[] = [
  {
    title: "匿名玩家編號",
    body: "第一次送出答案時，網站會在你的瀏覽器存一個 cookie，內容是一串隨機編號，不含名字、Email 或任何帳號。它只用來記住你今天答過哪幾題，避免重複計分。這個 cookie 保存一年，清除瀏覽器 cookie 就會消失。",
  },
  {
    title: "你的答案和分數",
    body: "答對的答案和分數會和匿名編號一起存在伺服器，用來算出你今天贏過多少人。3 天後自動刪除。",
  },
  {
    title: "沒對上的答案",
    body: "沒對上任何答案的字詞會被記下來，但不會和你的編號連在一起。我會定期看這份清單，把合理的答案補進題庫。請不要在答案欄輸入個人資料。",
  },
  {
    title: "每個答案的人數",
    body: "每個答案被多少人答過只記總數，用來決定答案有多小眾。",
  },
  {
    title: "瀏覽器裡的進度",
    body: "今天玩到第幾題、還剩幾秒，存在你自己的瀏覽器裡，不會另外傳到伺服器。",
  },
  {
    title: "IP 位址",
    body: "為了防止有人大量送出答案，伺服器會暫時用 IP 位址限制送出速度，大約一兩分鐘後就清掉。",
  },
  {
    title: "流量統計",
    body: "網站用 Vercel Web Analytics 計算瀏覽次數。它不使用 cookie，只看得到頁面、來源網站、國家和裝置類型這類總數，認不出個別的人。",
  },
  {
    title: "誰經手這些資料",
    body: "網站架在 Vercel，資料存在 Upstash 和 Supabase。資料不會賣給任何人，也不會拿去做廣告。",
  },
];

/** The privacy page: static, so it is prerendered at build time. */
export default function Privacy() {
  return (
    <main className="page legal">
      <Header right="隱私說明" />
      <h1 className="legal__title">隱私說明</h1>
      <p className="legal__lead">
        小眾生存指南不用註冊，也沒有廣告。下面是這個網站會記下的東西，以及保存多久。
      </p>

      <dl className="legal__list">
        {ITEMS.map((item) => (
          <div key={item.title} className="legal__item">
            <dt className="legal__term">{item.title}</dt>
            <dd className="legal__text">{item.body}</dd>
          </div>
        ))}
      </dl>

      <p className="legal__contact">
        有問題可以到 Threads 私訊{" "}
        <a
          href="https://www.threads.com/@niche_guide_tw"
          target="_blank"
          rel="noopener noreferrer"
        >
          @niche_guide_tw
        </a>
        。
      </p>

      <p className="legal__updated">最後更新：2026 年 12 月 27 日</p>
      <Link href="/" className="link-btn legal__back">
        回首頁
      </Link>
    </main>
  );
}
