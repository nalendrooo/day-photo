'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Header from '@/components/Header';
import FrameTryOn from '@/components/FrameTryOn';
import Lightbox, { type LightboxItem } from '@/components/Lightbox';
import { useMe } from '@/lib/auth';
import { listFrames } from '@/lib/frame';
import { listResults } from '@/lib/session';
import { groupFrames, type CustomFrame, type ResultSummary } from '@/lib/types';

const frameDetail = (f: CustomFrame) => `${f.shots.join(' / ')} FOTO · ${f.holes.length} LUBANG`;

export default function Home() {
  const router = useRouter();
  const me = useMe();
  const [history, setHistory] = useState<ResultSummary[] | null>(null);
  const [frames, setFrames] = useState<CustomFrame[] | null>(null);
  const groupCount = useMemo(() => new Set((frames ?? []).map(f => f.group || '')).size, [frames]);

  useEffect(() => {
    if (me) listResults().then(setHistory).catch(() => setHistory([]));
  }, [me]);

  // Daftar frame publik — tampil juga untuk pengunjung yang belum login.
  useEffect(() => {
    listFrames().then(setFrames).catch(() => setFrames([]));
  }, []);

  function needLogin(next: string) {
    if (me) return false;
    router.push(`/login?next=${encodeURIComponent(next)}`);
    return true;
  }

  // ---- Tampilan besar frame sebelum dipakai
  const [openFrame, setOpenFrame] = useState<number | null>(null);
  const closeFrame = useCallback(() => setOpenFrame(null), []);
  const frameItems = useMemo<LightboxItem[]>(
    () => (frames ?? []).map(f => ({ src: f.src, label: f.name, detail: frameDetail(f), checker: true })),
    [frames],
  );

  // ---- Coba frame dengan kamera (pratinjau lokal, tanpa login)
  const [tryOn, setTryOn] = useState<CustomFrame | null>(null);
  const closeTryOn = useCallback(() => setTryOn(null), []);

  function pickFrame(f: CustomFrame) {
    const href = `/booth?frame=${f.id}`;
    if (!needLogin(href)) router.push(href);
  }

  return (
    <>
      <Header tag="v1.1" />
      <main className="wrap">
        <section className="hero">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="hero-logo" src="/assets/logo-ddaysbooth-susun.svg" alt="ddaysbooth" width={570} height={360} />
          <h1>JEPRET.<br />CETAK.<br />SELESAI.</h1>
          <p>Photobooth mentah di browser. Pilih frame, jepret atau unggah foto, unduh stripnya, bagikan link-nya.</p>
          <div className="row">
            <Link href="/booth" className="btn primary" onClick={e => { if (needLogin('/booth')) e.preventDefault(); }}>
              Mulai foto →
            </Link>
            <Link href="/booth" className="btn" onClick={e => { if (needLogin('/booth')) e.preventDefault(); }}>
              Unggah foto
            </Link>
            {me?.role === 'admin' && <Link href="/hasil" className="btn">Contoh hasil</Link>}
          </div>
        </section>

        <section className="card">
          <h2>Hasil saya</h2>
          {me === undefined || (me && history === null) ? (
            <div className="spinner" aria-label="Memuat" />
          ) : me === null ? (
            <div className="row">
              <p className="muted" style={{ flexBasis: '100%' }}>MASUK UNTUK MENYIMPAN &amp; MELIHAT HASIL FOTOMU.</p>
              <Link href="/login" className="btn">Masuk</Link>
              <Link href="/register" className="btn">Daftar</Link>
            </div>
          ) : history!.length === 0 ? (
            <p className="muted">BELUM ADA FOTO.</p>
          ) : (
            <div className="history">
              {history!.map(s => (
                <Link key={s.id} href={`/result/${s.id}`} title={s.isPublic ? 'Publik' : 'Privat'}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.strip} alt="" loading="lazy" />
                  {s.isPublic && <span className="badge">PUBLIK</span>}
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <h2>Jelajahi frame</h2>
          {frames === null ? (
            <div className="spinner" aria-label="Memuat" />
          ) : frames.length === 0 ? (
            <p className="muted">BELUM ADA FRAME.</p>
          ) : (
            <>
              <p className="hint" style={{ margin: 0 }}>
                {frames.length} frame tersedia. Klik gambar untuk memperbesar, atau coba langsung dengan kameramu.
              </p>
              {groupFrames(frames).map(g => (
              <div key={g.group} className="frame-group">
              {groupCount > 1 && <h3 className="frame-group-title">{g.group} <small>({g.frames.length})</small></h3>}
              <div className="browse">
                {g.frames.map(f => { const i = frames.indexOf(f); return (
                  <div key={f.id} className="browse-card">
                    <button className="browse-open" onClick={() => setOpenFrame(i)} aria-label={`Perbesar frame ${f.name}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={f.src} alt="" loading="lazy" />
                      <span className="browse-zoom" aria-hidden="true">⤢</span>
                    </button>
                    <span className="browse-name">{f.name}</span>
                    <span className="browse-meta">{frameDetail(f)}</span>
                    <button className="browse-cam" onClick={() => setTryOn(f)}>📷 Coba kamera</button>
                  </div>
                ); })}
              </div>
              </div>
              ))}
            </>
          )}
        </section>
      </main>
      {openFrame !== null && frames && (
        <Lightbox
          items={frameItems}
          index={openFrame}
          onIndex={setOpenFrame}
          onClose={closeFrame}
          actions={[
            { label: '📷 Coba kamera', onClick: i => { setOpenFrame(null); setTryOn(frames[i]); } },
            { label: 'Pakai frame ini →', onClick: i => pickFrame(frames[i]), primary: true },
          ]}
        />
      )}
      {tryOn && <FrameTryOn frame={tryOn} onClose={closeTryOn} onUse={() => pickFrame(tryOn)} />}
    </>
  );
}
