'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import AdminGate from '@/components/AdminGate';
import Header from '@/components/Header';
import { fmtDate, fmtDateTime, getUserDetail } from '@/lib/admin';
import { ApiError, errorMessage } from '@/lib/api';
import type { AdminUser, ResultSummary } from '@/lib/types';

export default function AdminUserDetailPage() {
  return <AdminGate><UserDetail /></AdminGate>;
}

function UserDetail() {
  const { username } = useParams<{ username: string }>();
  const [data, setData] = useState<{ user: AdminUser; results: ResultSummary[] } | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getUserDetail(decodeURIComponent(username))
      .then(setData)
      .catch(err => {
        setData(null);
        setError(err instanceof ApiError && err.status === 404 ? null : errorMessage(err, 'Gagal memuat user.'));
      });
  }, [username]);

  return (
    <>
      <Header tag="ADMIN · USER" />
      <main className="wrap">
        <div><Link href="/admin/users" className="btn">← Semua user</Link></div>
        {data === undefined && <div className="spinner" aria-label="Memuat" />}
        {data === null && (
          <section className="card">
            <h2>404</h2>
            <p className="muted">{error ?? 'USER TIDAK DITEMUKAN.'}</p>
          </section>
        )}
        {data && (
          <>
            <section className="card">
              <h2>@{data.user.username}</h2>
              <div className="stats">
                <span>PERAN <b>{data.user.role === 'admin' ? 'ADMIN' : 'USER'}</b></span>
                <span>DAFTAR <b>{fmtDate(data.user.createdAt)}</b></span>
                <span><b>{data.user.results}</b> HASIL</span>
                <span><b>{data.user.publicResults}</b> PUBLIK</span>
              </div>
            </section>
            <section className="card">
              <h2>Hasil foto</h2>
              {data.results.length === 0 ? <p className="muted">USER INI BELUM PUNYA HASIL FOTO.</p> : (
                <div className="history">
                  {data.results.map(r => (
                    <Link key={r.id} href={`/result/${r.id}`} title={`${fmtDateTime(r.at)} · ${r.isPublic ? 'Publik' : 'Privat'}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={r.strip} alt="" loading="lazy" />
                      <span className={r.isPublic ? 'badge' : 'badge private'}>{r.isPublic ? 'PUBLIK' : 'PRIVAT'}</span>
                      <span className="history-date">{fmtDate(r.at)}</span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </>
  );
}
