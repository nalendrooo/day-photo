'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Header from '@/components/Header';
import { useMe } from '@/lib/auth';

/** Tampilkan `children` hanya untuk admin; selain itu spinner / pesan 403 / ajakan masuk. */
export default function AdminGate({ children }: { children: React.ReactNode }) {
  const me = useMe();
  const path = usePathname();

  if (me?.role === 'admin') return <>{children}</>;
  return (
    <>
      <Header tag="ADMIN" />
      <main className="wrap narrow">
        {me === undefined ? <div className="spinner" aria-label="Memuat" /> : (
          <section className="card">
            <h2>403</h2>
            <p className="muted">HALAMAN INI KHUSUS ADMIN.</p>
            <Link href={me ? '/' : `/login?next=${encodeURIComponent(path)}`} className="btn">{me ? '← Beranda' : 'Masuk'}</Link>
          </section>
        )}
      </main>
    </>
  );
}
