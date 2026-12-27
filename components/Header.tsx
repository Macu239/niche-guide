import Link from "next/link";

/**
 * The page head: wordmark on the left, a date or counter on the right, one hairline under it.
 * @param date - The Taipei date (YYYY-MM-DD), shown as 「12 月 20 日」 unless `right` is given. Optional: no date, no meta.
 * @param right - Text for the right side instead of the date.
 */
export default function Header({ date, right }: { date?: string; right?: string }) {
  const [, m, d] = (date ?? "").split("-").map(Number);
  const meta = right ?? (date ? `${m} 月 ${d} 日` : null);
  return (
    <header className="site-header">
      <Link href="/" className="site-header__name">
        小眾生存指南
      </Link>
      {meta && <span className="site-header__meta">{meta}</span>}
    </header>
  );
}
