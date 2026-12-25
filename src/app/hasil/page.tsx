'use client';

import { useCallback, useEffect, useState } from 'react';
import Header from '@/components/Header';

const PHOTOS = [1, 2, 3, 4, 5, 6].map(n => `/media/originalImage${n}.jpeg`);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

function download(href: string, name: string) {
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  a.click();
}

export default function Hasil() {
  const [open, setOpen] = useState<number | null>(null);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => { setCanShare(!!navigator.share && !!navigator.canShare); }, []);

  const move = useCallback((d: number) => {
    setOpen(i => (i === null ? i : (i + d + PHOTOS.length) % PHOTOS.length));
  }, []);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null);
      if (e.key === 'ArrowLeft') move(-1);
      if (e.key === 'ArrowRight') move(1);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [open, move]);

  async function downloadAll() {
    for (let i = 0; i < PHOTOS.length; i++) {
      download(PHOTOS[i], `ddaysbooth-foto-${i + 1}.jpeg`);
      await sleep(300);
    }
  }

  async function share() {
    try {
      const blob = await (await fetch('/media/strip.jpeg')).blob();
      const file = new File([blob], 'ddaysbooth-strip.jpeg', { type: blob.type });
      if (navigator.canShare({ files: [file] })) await navigator.share({ files: [file] });
    } catch { /* dibatalkan */ }
  }

  return (
    <>
      <Header tag="HASIL FOTOMU" />
      <main className="wrap">
        <section className="hero">
          <h1>FOTO<br />KAMU<br />SIAP.</h1>
          <p>Unduh strip, foto satuan, GIF, atau videonya. Semua tersimpan offline di project ini.</p>
        </section>

        <section className="card">
          <h2>Strip</h2>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="strip" src="/media/strip.jpeg" alt="Strip foto" />
          <div className="row center">
            <a className="btn primary" href="/media/strip.jpeg" download="ddaysbooth-strip.jpeg">Unduh strip ↓</a>
            {canShare && <button className="btn" onClick={share}>Bagikan</button>}
          </div>
        </section>

        <section className="card">
          <h2>Foto satuan</h2>
          <div className="grid">
            {PHOTOS.map((src, i) => (
              <button key={src} className="thumb" onClick={() => setOpen(i)} aria-label={`Buka foto ${i + 1}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={`Foto ${i + 1}`} loading="lazy" />
              </button>
            ))}
          </div>
          <div className="row"><button className="btn" onClick={downloadAll}>Unduh semua ↓</button></div>
        </section>

        <section className="card">
          <h2>GIF &amp; Video</h2>
          <div className="media">
            <figure>
              <video src="/media/loop.mp4" autoPlay loop muted playsInline />
              <figcaption>GIF <a href="/media/loop.mp4" download="ddaysbooth-gif.mp4">Unduh ↓</a></figcaption>
            </figure>
            <figure>
              <video src="/media/video.mp4" controls playsInline preload="metadata" />
              <figcaption>Video <a href="/media/video.mp4" download="ddaysbooth-video.mp4">Unduh ↓</a></figcaption>
            </figure>
          </div>
        </section>
      </main>

      {open !== null && (
        <div className="lightbox" onClick={e => { if (e.target === e.currentTarget) setOpen(null); }}>
          <button className="close" onClick={() => setOpen(null)} aria-label="Tutup">×</button>
          <button className="prev" onClick={() => move(-1)} aria-label="Sebelumnya">‹</button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={PHOTOS[open]} alt={`Foto ${open + 1}`} />
          <button className="next" onClick={() => move(1)} aria-label="Berikutnya">›</button>
        </div>
      )}
    </>
  );
}
