'use client';

import { useEffect, useRef, useState } from 'react';
import { saveFile } from '@/lib/download';
import { recordCanvas, videoExt } from '@/lib/live';
import { coverDraw, loadFrameImage, photoMap } from '@/lib/strip';
import type { CustomFrame } from '@/lib/types';

type Props = {
  photos: string[];
  clips: (string | null)[];
  frame: CustomFrame;
  filter: string;
  baseName: string;
};

// Resolusi kanvas = resolusi video unduhan (tampilan di layar dikecilkan lewat CSS).
const MAX_W = 1080;
const MAX_H = 2400;
const RECORD_MS = 3200; // ±panjang satu klip Live

const loadImg = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });

/** Strip dalam frame yang "hidup": tiap lubang memutar klip Live-nya (foto diam bila tanpa klip). */
export default function LiveStrip({ photos, clips, frame, filter, baseName }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videosRef = useRef<(HTMLVideoElement | null)[]>([]);
  const [ready, setReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clipsKey = clips.join('|');
  const photosKey = photos.join('|');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let alive = true;
    let raf = 0;
    const s = Math.min(1, MAX_W / frame.width, MAX_H / frame.height);
    // Dimensi genap: wajib untuk encoder H.264 (mp4).
    canvas.width = Math.round((frame.width * s) / 2) * 2;
    canvas.height = Math.round((frame.height * s) / 2) * 2;
    const ctx = canvas.getContext('2d')!;
    const map = photoMap(frame.holes, photos.length);

    // crossOrigin wajib agar kanvas tidak "tercemar" dan tetap bisa direkam.
    const videos = clips.map(url => {
      if (!url) return null;
      const v = document.createElement('video');
      v.crossOrigin = 'anonymous';
      v.muted = true;
      v.loop = true;
      v.playsInline = true;
      v.src = url;
      v.play().catch(() => {});
      return v;
    });
    videosRef.current = videos;

    Promise.all([Promise.all(photos.map(loadImg)), loadFrameImage(frame)])
      .then(([imgs, overlay]) => {
        if (!alive) return;
        setReady(true);
        const draw = () => {
          raf = requestAnimationFrame(draw);
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          frame.holes.forEach((r, j) => {
            const k = map[j];
            const v = videos[k];
            const src = v && v.readyState >= 2 ? v : imgs[k];
            if (!src) return;
            const x = r.x * s, y = r.y * s, w = r.w * s, h = r.h * s;
            ctx.save();
            ctx.beginPath();
            ctx.rect(x, y, w, h);
            ctx.clip();
            ctx.filter = filter;
            coverDraw(ctx, src, x, y, w, h);
            ctx.restore();
          });
          ctx.drawImage(overlay, 0, 0, canvas.width, canvas.height);
        };
        draw();
      })
      .catch(() => alive && setError('Gagal memuat Live strip.'));

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      videos.forEach(v => { if (v) { v.pause(); v.removeAttribute('src'); v.load(); } });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photosKey, clipsKey, frame.id, filter]);

  async function download() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setRecording(true);
    setError(null);
    try {
      // Mulai semua klip dari awal agar video hasil rekaman rapi.
      videosRef.current.forEach(v => { if (v) v.currentTime = 0; });
      const blob = await recordCanvas(canvas, RECORD_MS);
      if (!blob) throw new Error();
      const url = URL.createObjectURL(blob);
      saveFile(url, `${baseName}-live-strip.${videoExt(blob.type)}`);
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setError('Gagal membuat video Live strip.');
    } finally {
      setRecording(false);
    }
  }

  return (
    <div className="live-strip">
      <canvas ref={canvasRef} aria-label="Live strip dalam frame" className={ready ? '' : 'loading'} />
      {error && <p className="error">{error}</p>}
      <button className="btn primary" onClick={download} disabled={!ready || recording}>
        {recording ? 'Merekam video… (±3 dtk)' : 'Unduh video Live strip ↓'}
      </button>
    </div>
  );
}
