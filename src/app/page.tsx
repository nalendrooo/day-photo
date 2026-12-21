'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import Header from '@/components/Header';
import { allSessions } from '@/lib/db';
import { createSession } from '@/lib/session';
import { SHOTS, type Session } from '@/lib/types';

const readFile = (f: File) =>
  new Promise<string>(res => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result as string);
    fr.readAsDataURL(f);
  });

export default function Home() {
  const router = useRouter();
  const [history, setHistory] = useState<Session[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    allSessions().then(l => setHistory(l.sort((a, b) => b.at - a.at))).catch(() => setHistory([]));
  }, []);

  async function onFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []).slice(0, SHOTS);
    if (!files.length) return;
    const photos = await Promise.all(files.map(readFile));
    while (photos.length < SHOTS) photos.push(photos[photos.length - 1]);
    e.target.value = '';
    const s = await createSession(photos);
    router.push(`/result/${s.id}`);
  }

  return (
    <>
      <Header tag="v1.0 / OFFLINE" />
      <main className="wrap">
        <section className="hero">
          <h1>JEPRET.<br />CETAK.<br />SELESAI.</h1>
          <p>Photobooth mentah di browser. 3 foto, bingkai tebal, unduh stripnya. Tanpa server, tanpa basa-basi.</p>
          <div className="row">
            <Link href="/booth" className="btn primary">Mulai foto →</Link>
            <button className="btn" onClick={() => fileRef.current?.click()}>Unggah foto</button>
            <Link href="/hasil" className="btn">Hasil foto saya</Link>
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={onFiles} />
          </div>
        </section>

        <section className="card">
          <h2>Riwayat</h2>
          {history === null ? (
            <div className="spinner" aria-label="Memuat" />
          ) : history.length === 0 ? (
            <p className="muted">BELUM ADA FOTO.</p>
          ) : (
            <div className="history">
              {history.map(s => (
                <Link key={s.id} href={`/result/${s.id}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.strip} alt="" />
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>
    </>
  );
}
