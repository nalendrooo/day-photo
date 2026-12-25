'use client';

import { useEffect, useState } from 'react';

/**
 * `download` = nama dasar file (tanpa ekstensi) untuk tombol unduh.
 * `checker` = beri latar bergaris di belakang gambar (agar area transparan, mis. lubang frame, terlihat).
 * `detail`  = teks kecil tambahan di bawah label.
 */
export type LightboxItem = { src: string; label: string; filter?: string; download?: string; checker?: boolean; detail?: string };

type Props = {
  items: LightboxItem[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  /** Bila diisi, tampilkan tombol unduh untuk item yang punya `download`. */
  onDownload?: (item: LightboxItem) => void;
  /** Tombol aksi di bawah gambar, mis. "Pakai frame ini →". `primary` = tombol utama (merah). */
  actions?: { label: string; onClick: (index: number) => void; primary?: boolean }[];
};

export default function Lightbox({ items, index, onIndex, onClose, onDownload, actions }: Props) {
  const action = actions?.length ? actions : null;
  const [zoom, setZoom] = useState(false);
  const many = items.length > 1;
  const item = items[index];

  useEffect(() => setZoom(false), [index]);

  useEffect(() => {
    const move = (d: number) => onIndex((index + d + items.length) % items.length);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (many && e.key === 'ArrowLeft') move(-1);
      if (many && e.key === 'ArrowRight') move(1);
    };
    addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [index, items.length, many, onIndex, onClose]);

  if (!item) return null;

  return (
    <div
      className={['lightbox', zoom && 'zoom', action && 'has-action'].filter(Boolean).join(' ')}
      role="dialog"
      aria-modal="true"
      aria-label={item.label}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={item.src}
        alt={item.label}
        className={item.checker ? 'lb-checker' : undefined}
        style={item.filter && item.filter !== 'none' ? { filter: item.filter } : undefined}
        onClick={() => setZoom(z => !z)}
        title={zoom ? 'Klik untuk perkecil' : 'Klik untuk perbesar'}
      />
      {action ? (
        <div className="lb-footer">
          <span className="lb-caption static">
            {item.label}{many && ` · ${index + 1}/${items.length}`}
            {item.detail && <small>{item.detail}</small>}
          </span>
          <div className="lb-actions">
            {action.map(a => (
              <button key={a.label} className={a.primary ? 'lb-action' : 'lb-action secondary'} onClick={() => a.onClick(index)}>
                {a.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <span className="lb-caption">
          {item.label}{many && ` · ${index + 1}/${items.length}`}
        </span>
      )}
      <button className="close" onClick={onClose} aria-label="Tutup">×</button>
      {onDownload && item.download && (
        <button
          className="lb-download"
          onClick={() => onDownload(item)}
          aria-label={`Unduh ${item.label}`}
        >
          Unduh ↓
        </button>
      )}
      {many && (
        <>
          <button className="prev" onClick={() => onIndex((index - 1 + items.length) % items.length)} aria-label="Sebelumnya">‹</button>
          <button className="next" onClick={() => onIndex((index + 1) % items.length)} aria-label="Berikutnya">›</button>
        </>
      )}
    </div>
  );
}
