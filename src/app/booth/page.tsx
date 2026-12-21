'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import Header from '@/components/Header';
import { grabFrame } from '@/lib/strip';
import { createSession } from '@/lib/session';
import { SHOTS } from '@/lib/types';

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export default function Booth() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);
  const [shots, setShots] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    let alive = true;
    navigator.mediaDevices
      ?.getUserMedia({ video: { width: 1280, height: 960, facingMode: 'user' }, audio: false })
      .then(s => {
        if (!alive) { s.getTracks().forEach(t => t.stop()); return; }
        streamRef.current = s;
        if (videoRef.current) videoRef.current.srcObject = s;
      })
      .catch(() => setError(true));
    if (!navigator.mediaDevices) setError(true);
    return () => { alive = false; stop(); };
  }, [stop]);

  async function shoot() {
    if (!streamRef.current || !videoRef.current) return;
    setBusy(true);
    const taken: string[] = [];
    setShots([]);
    for (let i = 0; i < SHOTS; i++) {
      for (let n = 3; n > 0; n--) { setCount(n); await sleep(1000); }
      setCount(null);
      taken.push(grabFrame(videoRef.current));
      setShots([...taken]);
      setFlash(true); await sleep(60); setFlash(false);
      await sleep(500);
    }
    const s = await createSession(taken);
    stop();
    router.push(`/result/${s.id}`);
  }

  return (
    <>
      <Header tag="BOOTH" />
      <main className="wrap">
        <div className="viewfinder">
          <video ref={videoRef} autoPlay playsInline muted />
          {count !== null && <div className="countdown">{count}</div>}
          <div className={flash ? 'flash on' : 'flash'} />
          {error && (
            <div className="cam-error">Kamera tidak bisa dipakai. Izinkan akses kamera, atau unggah foto dari beranda.</div>
          )}
        </div>
        <div className="thumbs">
          {Array.from({ length: SHOTS }, (_, i) =>
            shots[i]
              // eslint-disable-next-line @next/next/no-img-element
              ? <img key={i} src={shots[i]} alt={`Foto ${i + 1}`} />
              : <div key={i} className="slot" />,
          )}
        </div>
        <div className="row">
          <Link href="/" className="btn">← Kembali</Link>
          <button className="btn primary" onClick={shoot} disabled={busy || error}>
            {busy ? 'Bersiap…' : 'Jepret!'}
          </button>
        </div>
      </main>
    </>
  );
}
