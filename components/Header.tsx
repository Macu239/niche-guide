import Link from "next/link";

/**
 * The page head: wordmark on the left, a date or counter on the right, one hairline under it.
 * @param date - The Taipei date (YYYY-MM-DD), shown as 「12 月 20 日」 unless `right` is given.
 * @param right - Text for the right side instead of the date.
 */
export default function Header({ date, right }: { date: string; right?: string }) {
  const [, m, d] = date.split("-").map(Number);
  return (
    <header className="site-header">
      <Link href="/" className="site-header__name">
        小眾生存指南
      </Link>
      <span className="site-header__meta">{right ?? `${m} 月 ${d} 日`}</span>
    </header>
  );
}
