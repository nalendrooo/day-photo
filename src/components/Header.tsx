import Link from 'next/link';

export default function Header({ tag }: { tag?: string }) {
  return (
    <header className="top">
      <Link href="/" className="brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/logo.svg" alt="" width={36} height={36} />
        KILATBOX
      </Link>
      {tag && <span className="tag">{tag}</span>}
    </header>
  );
}
