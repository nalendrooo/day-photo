'use client';

import { useEffect, useRef, useState } from 'react';
import { drawLiveSlot, loadFrameImage } from '@/lib/strip';
import type { CustomFrame } from '@/lib/types';

type Props = {
  frame: CustomFrame;
  onClose: () => void;
  /** Tanpa `onUse` (mis. di halaman admin) tombol "Pakai frame ini" disembunyikan. */
  onUse?: () => void;
};

const MAX_W = 600;
const MAX_H = 1500;

/**
 * Coba frame dengan kamera: wajah pengguna tampil langsung di semua lubang frame.
 * Kamera hanya diproses di perangkat — tidak ada yang diunggah.
 */
export default function FrameTryOn({ frame, onClose, onUse }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  // Kamera menyala selama jendela terbuka; dimatikan saat ditutup.
  useEffect(() => {
    let alive = true;
    let stream: MediaStream | null = null;
    if (!navigator.mediaDevices) { setStatus('error'); return; }
    navigator.mediaDevices
      .getUserMedia({ video: { width: 1280, height: 960, facingMode: 'user' }, audio: false })
      .then(s => {
        if (!alive) { s.getTracks().forEach(t => t.stop()); return; }
        stream = s;
        if (videoRef.current) videoRef.current.srcObject = s;
        setStatus('ready');
      })
      .catch(() => alive && setStatus('error'));
    return () => { alive = false; stream?.getTracks().forEach(t => t.stop()); };
  }, []);

  // Gambar kamera ke tiap lubang, lalu frame di atasnya.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let raf = 0;
    let alive = true;
    const s = Math.min(1, MAX_W / frame.width, MAX_H / frame.height);
    canvas.width = Math.round(frame.width * s);
    canvas.height = Math.round(frame.height * s);
    const ctx = canvas.getContext('2d')!;
    loadFrameImage(frame).then(overlay => {
      if (!alive) return;
      const draw = () => {
        raf = requestAnimationFrame(draw);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#ccc';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.setTransform(s, 0, 0, s, 0, 0);
        const v = videoRef.current;
        if (v?.videoWidth) for (const r of frame.holes) drawLiveSlot(ctx, v, frame, overlay, r);
        ctx.drawImage(overlay, 0, 0, frame.width, frame.height);
      };
      draw();
    }).catch(() => alive && setStatus('error'));
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, [frame]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  return (
    <div className="tryon" role="dialog" aria-modal="true" aria-label={`Coba frame ${frame.name}`}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="tryon-panel">
        <div className="tryon-head">
          <span className="label">📷 Coba: {frame.name}</span>
          <button className="tryon-close" onClick={onClose} aria-label="Tutup">×</button>
        </div>
        <video ref={videoRef} autoPlay playsInline muted hidden />
        <div className="tryon-stage">
          <canvas ref={canvasRef} aria-label="Pratinjau kamera di dalam frame" />
          {status === 'loading' && <div className="tryon-msg">Menyalakan kamera…</div>}
          {status === 'error' && <div className="tryon-msg error">Kamera tidak bisa dipakai. Izinkan akses kamera di browser.</div>}
        </div>
        <p className="hint" style={{ margin: 0, textAlign: 'center' }}>Hanya pratinjau — tidak ada foto yang diambil atau diunggah.</p>
        <div className="row center">
          <button className="btn" onClick={onClose}>Tutup</button>
          {onUse && <button className="btn primary" onClick={onUse}>Pakai frame ini →</button>}
        </div>
      </div>
    </div>
  );
}
