'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import AdminGate from '@/components/AdminGate';
import Header from '@/components/Header';
import { fmtDate, fmtDateTime, listUsers } from '@/lib/admin';
import { errorMessage } from '@/lib/api';
import type { AdminUser } from '@/lib/types';

export default function AdminUsersPage() {
  return <AdminGate><UsersList /></AdminGate>;
}

function UsersList() {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');

  useEffect(() => {
    listUsers().then(setUsers).catch(err => { setError(errorMessage(err, 'Gagal memuat user.')); setUsers([]); });
  }, []);

  const shown = useMemo(
    () => users?.filter(u => u.username.includes(q.trim().toLowerCase())) ?? null,
    [users, q],
  );
  const totalResults = users?.reduce((n, u) => n + u.results, 0) ?? 0;

  return (
    <>
      <Header tag="ADMIN · USER" />
      <main className="wrap">
        <section className="card">
          <h2>User terdaftar</h2>
          {users && (
            <div className="stats">
              <span><b>{users.length}</b> USER</span>
              <span><b>{totalResults}</b> HASIL FOTO</span>
            </div>
          )}
          <label className="field auth">
            <span className="label">Cari username</span>
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="mis. budi" autoCapitalize="none" spellCheck={false} />
          </label>
          {error && <p className="error">{error}</p>}
          {shown === null ? <div className="spinner" aria-label="Memuat" /> : shown.length === 0 ? (
            <p className="muted">{q ? 'TIDAK ADA USER YANG COCOK.' : 'BELUM ADA USER.'}</p>
          ) : (
            <ul className="user-list">
              {shown.map(u => (
                <li key={u.username}>
                  <Link href={`/admin/users/${encodeURIComponent(u.username)}`} className="user-row">
                    <span className="user-name">
                      @{u.username}
                      {u.role === 'admin' && <b className="role">ADMIN</b>}
                    </span>
                    <span className="user-meta">Daftar {fmtDate(u.createdAt)}</span>
                    <span className="user-meta">
                      <b>{u.results}</b> hasil{u.publicResults > 0 && ` · ${u.publicResults} publik`}
                    </span>
                    <span className="user-meta">
                      {u.lastResultAt ? `Terakhir ${fmtDateTime(u.lastResultAt)}` : 'Belum pernah foto'}
                    </span>
                    <span className="user-go" aria-hidden="true">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
