'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import Header from '@/components/Header';
import { getSession, saveSession } from '@/lib/db';
import { renderStrip } from '@/lib/strip';
import { FILTERS, FRAMES, type FilterId, type FrameId, type Session } from '@/lib/types';

export default function Result() {
  const { id } = useParams<{ id: string }>();
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    getSession(id).then(s => setSession(s ?? null)).catch(() => setSession(null));
  }, [id]);

  async function change(patch: { frame?: FrameId; filter?: FilterId }) {
    if (!session) return;
    const next = { ...session, ...patch };
    next.strip = await renderStrip(next.photos, next.frame, next.filter);
    await saveSession(next);
    setSession(next);
  }

  function download() {
    if (!session) return;
    const a = document.createElement('a');
    a.href = session.strip;
    a.download = `kilatbox-${session.id.slice(0, 8)}.jpg`;
    a.click();
  }

  return (
    <>
      <Header tag="HASIL" />
      <main className="wrap">
        {session === undefined && <div className="spinner" aria-label="Memuat" />}
        {session === null && (
          <section className="card">
            <h2>404</h2>
            <p className="muted">HASIL TIDAK DITEMUKAN DI PERANGKAT INI.</p>
            <Link href="/" className="btn">← Beranda</Link>
          </section>
        )}
        {session && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="strip" src={session.strip} alt="Hasil strip foto" />
            <section className="card">
              <h2>Atur</h2>
              <span className="label">Bingkai</span>
              <div className="chips">
                {FRAMES.map(f => (
                  <button key={f.id} className={session.frame === f.id ? 'chip active' : 'chip'} onClick={() => change({ frame: f.id })}>
                    {f.name}
                  </button>
                ))}
              </div>
              <span className="label">Filter</span>
              <div className="chips">
                {FILTERS.map(f => (
                  <button key={f.id} className={session.filter === f.id ? 'chip active' : 'chip'} onClick={() => change({ filter: f.id })}>
                    {f.name}
                  </button>
                ))}
              </div>
            </section>
            <div className="row center">
              <Link href="/" className="btn">← Beranda</Link>
              <Link href="/booth" className="btn">Foto ulang</Link>
              <button className="btn primary" onClick={download}>Unduh ↓</button>
            </div>
          </>
        )}
      </main>
    </>
  );
}
