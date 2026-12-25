'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { logout, useMe } from '@/lib/auth';

const ADMIN_LINKS = [
  { href: '/admin/frames', label: 'Frame' },
  { href: '/admin/users', label: 'User' },
];

export default function Header({ tag }: { tag?: string }) {
  const me = useMe();
  const path = usePathname();
  // Di halaman login/daftar link "Masuk" tidak perlu (dan dobel dengan label halaman).
  const onAuthPage = ['/login', '/register'].includes(path);

  async function onLogout() {
    await logout().catch(() => {});
    location.assign('/');
  }

  return (
    <header className="top">
      <Link href="/" className="brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/logo-ddaysbooth-latar-gelap.svg" alt="ddaysbooth" width={160} height={35} />
      </Link>
      <div className="top-right">
        {tag && <span className="tag">{tag}</span>}
        {me?.role === 'admin' && (
          <nav className="admin-nav" aria-label="Menu admin">
            {ADMIN_LINKS.map(l => (
              <Link
                key={l.href}
                href={l.href}
                className={path.startsWith(l.href) ? 'top-link active' : 'top-link'}
                aria-current={path.startsWith(l.href) ? 'page' : undefined}
              >
                {l.label}
              </Link>
            ))}
          </nav>
        )}
        {me === null && !onAuthPage && <Link href="/login" className="top-link">Masuk</Link>}
        {me && (
          <>
            <span className="who">@{me.username}{me.role === 'admin' && <b> ★ADMIN</b>}</span>
            <button className="top-link" onClick={onLogout}>Keluar</button>
          </>
        )}
      </div>
    </header>
  );
}
