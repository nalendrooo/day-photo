'use client';

import { useRef, useState } from 'react';

type Props = {
  src: string;
  /** URL video Live; null = foto biasa. */
  clip: string | null;
  alt: string;
  filter?: string;
  /** Klik/tap biasa (bukan tekan lama) → mis. buka tampilan besar. */
  onOpen: () => void;
};

const HOLD_MS = 250;

/**
 * Foto ala Live Photo iOS: diam secara default, klipnya diputar saat
 * kursor diarahkan (mouse) atau ditekan lama (layar sentuh).
 */
export default function LivePhoto({ src, clip, alt, filter, onOpen }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);
  const [playing, setPlaying] = useState(false);
  const style = filter && filter !== 'none' ? { filter } : undefined;

  function play() {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = 0;
    v.play().then(() => setPlaying(true)).catch(() => {});
  }

  function stop() {
    videoRef.current?.pause();
    setPlaying(false);
  }

  function clearHold() {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  }

  return (
    <button
      className={playing ? 'live-photo playing' : 'live-photo'}
      aria-label={clip ? `${alt} (Live — tahan untuk memutar)` : `Perbesar ${alt}`}
      onClick={() => {
        if (held.current) { held.current = false; return; } // akhir dari tekan lama, bukan tap
        onOpen();
      }}
      onPointerEnter={e => { if (clip && e.pointerType === 'mouse') play(); }}
      onPointerLeave={e => { if (e.pointerType === 'mouse') stop(); else { clearHold(); if (held.current) stop(); } }}
      onPointerDown={e => {
        if (!clip || e.pointerType === 'mouse') return;
        held.current = false;
        clearHold();
        holdTimer.current = setTimeout(() => { held.current = true; play(); }, HOLD_MS);
      }}
      onPointerUp={() => { clearHold(); if (held.current) stop(); }}
      onPointerCancel={() => { clearHold(); held.current = false; stop(); }}
      onContextMenu={e => { if (clip) e.preventDefault(); }} // cegah menu tekan-lama di HP
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} style={style} draggable={false} />
      {clip && (
        <>
          <video ref={videoRef} src={clip} muted playsInline loop preload="metadata" style={style} aria-hidden="true" />
          <span className="live-tag" aria-hidden="true">◉ LIVE</span>
        </>
      )}
    </button>
  );
}
