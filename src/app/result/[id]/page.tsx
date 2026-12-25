'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Header from '@/components/Header';
import Lightbox, { type LightboxItem } from '@/components/Lightbox';
import LivePhoto from '@/components/LivePhoto';
import LiveStrip from '@/components/LiveStrip';
import { errorMessage } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { downloadImage, downloadRemote, saveFile, type ImageFormat } from '@/lib/download';
import { getFrame, listFrames } from '@/lib/frame';
import { makeFramedGif, makeGif } from '@/lib/gif';
import { deleteResult, getResult, updateResult } from '@/lib/session';
import { renderStrip } from '@/lib/strip';
import { FILTERS, frameRef, type CustomFrame, type FilterId, type FrameRef, type Result } from '@/lib/types';

const GIF_SPEEDS = [
  { name: 'Lambat', ms: 1000 },
  { name: 'Normal', ms: 600 },
  { name: 'Cepat', ms: 300 },
];

export default function ResultPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const me = useMe();
  const [result, setResult] = useState<Result | null | undefined>(undefined);
  const [active, setActive] = useState<CustomFrame[]>([]);
  // Frame hasil ini dimuat terpisah: bisa saja sudah dihapus admin (soft delete) dan tak ada di daftar aktif.
  const [ownFrame, setOwnFrame] = useState<CustomFrame | null>(null);
  const customs = useMemo(
    () => (ownFrame && !active.some(f => f.id === ownFrame.id) ? [...active, ownFrame] : active),
    [active, ownFrame],
  );
  // Dari booth: /result/<id>?live_gagal=<n> bila sebagian klip Live gagal diunggah.
  const [liveFailed, setLiveFailed] = useState(0);
  useEffect(() => {
    setLiveFailed(Number(new URLSearchParams(location.search).get('live_gagal')) || 0);
  }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const closeLightbox = useCallback(() => setOpen(null), []);
  const isAdmin = me?.role === 'admin';

  useEffect(() => { setCanShare(typeof navigator.share === 'function'); }, []);

  useEffect(() => {
    let alive = true;
    getResult(id).then(r => { if (alive) setResult(r); }).catch(() => alive && setResult(null));
    listFrames().then(l => { if (alive) setActive(l); }).catch(() => {});
    return () => { alive = false; };
  }, [id]);

  const frameId = result?.frame.slice('custom:'.length);
  useEffect(() => {
    if (!frameId) return;
    let alive = true;
    getFrame(frameId).then(f => { if (alive) setOwnFrame(f); }).catch(() => {});
    return () => { alive = false; };
  }, [frameId]);

  // Pratinjau PNG (latar transparan) saat format PNG dipilih; null = tampilkan strip JPG tersimpan.
  const [pngStrip, setPngStrip] = useState<string | null>(null);

  const viewItems = useMemo<LightboxItem[]>(() => {
    if (!result) return [];
    const filter = FILTERS.find(f => f.id === result.filter)?.css ?? 'none';
    const base = `ddaysbooth-${result.id.slice(0, 8)}`;
    return [
      { src: pngStrip ?? result.strip, label: 'Strip', download: `${base}-strip`, checker: !!pngStrip },
      ...result.photos.map((src, i) => ({ src, label: `Foto ${i + 1}`, filter, download: `${base}-foto-${i + 1}` })),
    ];
  }, [result, pngStrip]);

  const [downloading, setDownloading] = useState(false);
  const [format, setFormat] = useState<ImageFormat>('jpg');

  // ---- GIF animasi dari foto-foto (dibuat di browser, ikut filter & kecepatan)
  const [gifDelay, setGifDelay] = useState(600);
  // URL blob tiap GIF; undefined = sedang dibuat, null = gagal.
  const [gifs, setGifs] = useState<{ framed?: string | null; photos?: string | null }>({});
  const photosKey = result?.photos.join('|') ?? '';
  const filterCss = result ? FILTERS.find(f => f.id === result.filter)?.css ?? 'none' : 'none';
  // Frame hasil ini (termasuk yang sudah dihapus admin; null selama masih dimuat).
  const resultFrame = (result && customs.find(f => frameRef(f) === result.frame)) || null;

  useEffect(() => {
    if (format !== 'png' || !result || !resultFrame) { setPngStrip(null); return; }
    let alive = true;
    renderStrip(result.photos, resultFrame, result.filter, { format: 'png' })
      .then(src => { if (alive) setPngStrip(src); })
      .catch(() => alive && setPngStrip(null));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [format, photosKey, result?.filter, result?.strip, resultFrame]);

  useEffect(() => {
    const photos = photosKey ? photosKey.split('|') : [];
    if (photos.length < 2) return;
    let alive = true;
    const urls: string[] = [];
    setGifs({});
    const opts = { filter: filterCss, delay: gifDelay };
    const make = (key: 'framed' | 'photos', job: Promise<Blob>) =>
      job
        .then(blob => {
          if (!alive) return;
          const url = URL.createObjectURL(blob);
          urls.push(url);
          setGifs(g => ({ ...g, [key]: url }));
        })
        .catch(() => alive && setGifs(g => ({ ...g, [key]: null })));
    make('photos', makeGif(photos, opts));
    if (resultFrame) make('framed', makeFramedGif(photos, resultFrame, opts));
    return () => {
      alive = false;
      urls.forEach(u => URL.revokeObjectURL(u));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photosKey, filterCss, gifDelay, resultFrame?.id]);

  /** Unduh satu item dalam format pilihan. Strip PNG dirender ulang dari foto asli + PNG frame agar tajam. */
  async function saveItem(it: LightboxItem) {
    const frame = result && customs.find(f => frameRef(f) === result.frame);
    if (it === viewItems[0] && format === 'png' && result && frame) {
      if (pngStrip) return saveFile(pngStrip, `${it.download}.png`);
      const png = await renderStrip(result.photos, frame, result.filter, { format: 'png' });
      return saveFile(png, `${it.download}.png`);
    }
    return downloadImage(it.src, it.download!, { filter: it.filter, format });
  }

  function downloadClip(i: number) {
    const url = result?.clips[i];
    if (!url) return;
    const ext = url.split('?')[0].endsWith('.mp4') ? 'mp4' : 'webm';
    downloadRemote(url, `ddaysbooth-${result.id.slice(0, 8)}-live-${i + 1}.${ext}`)
      .catch(() => setError(`Gagal mengunduh Live foto ${i + 1}.`));
  }

  function downloadItem(it: LightboxItem) {
    saveItem(it).catch(() => setError(`Gagal mengunduh ${it.label}.`));
  }

  async function downloadAllPhotos() {
    setDownloading(true);
    try {
      for (const it of viewItems.slice(1)) {
        await saveItem(it);
        await new Promise(r => setTimeout(r, 350)); // jeda agar browser tidak memblokir unduhan beruntun
      }
    } catch {
      setError('Gagal mengunduh sebagian foto.');
    } finally {
      setDownloading(false);
    }
  }

  async function run(task: () => Promise<void>, fallback: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try { await task(); } catch (err) { setError(errorMessage(err, fallback)); } finally { setBusy(false); }
  }

  /** Render ulang strip di browser lalu simpan ke server. */
  async function restyle(r: Result, patch: { frame?: FrameRef; filter?: FilterId }) {
    const filter = patch.filter ?? r.filter;
    // Frame lama tetap boleh dipakai walau sudah dihapus admin; bila tak bisa dimuat, pakai frame aktif pertama.
    const frame = customs.find(f => frameRef(f) === (patch.frame ?? r.frame)) ?? active[0];
    if (!frame) throw new Error('Tidak ada frame tersedia.');
    const strip = await renderStrip(r.photos, frame, filter);
    setResult(await updateResult(r.id, { frame: frameRef(frame), filter, strip }));
  }

  const change = (patch: { frame?: FrameRef; filter?: FilterId }) =>
    result && run(() => restyle(result, patch), 'Gagal menyimpan perubahan.');

  const togglePublic = () =>
    result && run(async () => setResult(await updateResult(result.id, { isPublic: !result.isPublic })), 'Gagal mengubah status berbagi.');

  function removeResult() {
    if (!result || !confirm('Hapus hasil foto ini? Tindakan ini tidak bisa dibatalkan.')) return;
    run(async () => { await deleteResult(result.id); router.push('/'); }, 'Gagal menghapus hasil.');
  }

  const shareUrl = typeof window === 'undefined' ? '' : `${location.origin}/result/${id}`;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { setError('Gagal menyalin link.'); }
  }

  async function nativeShare() {
    try { await navigator.share({ title: 'Strip foto ddaysbooth', url: shareUrl }); } catch { /* dibatalkan */ }
  }

  const download = () => viewItems[0] && downloadItem(viewItems[0]);

  return (
    <>
      <Header tag="HASIL" />
      <main className="wrap">
        {result === undefined && <div className="spinner" aria-label="Memuat" />}
        {result === null && (
          <section className="card">
            <h2>404</h2>
            <p className="muted">HASIL TIDAK DITEMUKAN, ATAU TIDAK DIBAGIKAN KE PUBLIK.</p>
            <div className="row">
              <Link href="/" className="btn">← Beranda</Link>
              {me === null && <Link href={`/login?next=/result/${id}`} className="btn">Masuk</Link>}
            </div>
          </section>
        )}
        {result && (
          <>
            {!result.isOwner && <p className="byline">Strip foto oleh <b>@{result.owner}</b></p>}
            {!result.isOwner && !result.isPublic && me?.role === 'admin' && (
              <p className="admin-note">Hasil privat · kamu melihatnya sebagai admin</p>
            )}
            <button className="strip-btn" onClick={() => setOpen(0)} aria-label="Perbesar strip foto" title="Perbesar">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className={pngStrip ? 'strip checker' : 'strip'} src={pngStrip ?? result.strip} alt="Hasil strip foto" style={{ opacity: busy ? 0.5 : 1 }} />
              <span className="expand" aria-hidden="true">⤢</span>
            </button>
            <div className="row center">
              <button className="btn primary" onClick={download} disabled={busy}>Unduh strip .{format} ↓</button>
            </div>
            <div className="format-row" role="group" aria-label="Format unduhan">
              <span className="label">Format unduhan</span>
              <div className="chips">
                {(['jpg', 'png'] as const).map(f => (
                  <button key={f} className={format === f ? 'chip active' : 'chip'} onClick={() => setFormat(f)} aria-pressed={format === f}>
                    .{f}
                  </button>
                ))}
              </div>
              <span className="hint" style={{ margin: 0 }}>
                {format === 'png' ? 'PNG: kualitas penuh, latar di sekitar frame transparan, file lebih besar.' : 'JPG: file lebih kecil, latar putih (JPG tidak mendukung transparansi).'} Berlaku untuk strip & foto satuan.
              </span>
            </div>
            <section className="card">
              <h2>Foto satuan</h2>
              <div className="shots">
                {viewItems.slice(1).map((it, i) => (
                  <figure key={i} className="shot">
                    <LivePhoto src={it.src} clip={result.clips[i]} alt={it.label} filter={it.filter} onOpen={() => setOpen(i + 1)} />
                    <figcaption>
                      <span>{it.label}</span>
                      <span className="shot-actions">
                        <button className="shot-dl" onClick={() => downloadItem(it)} aria-label={`Unduh ${it.label}`}>Unduh ↓</button>
                        {result.clips[i] && (
                          <button className="shot-dl live" onClick={() => downloadClip(i)} aria-label={`Unduh video Live ${it.label}`}>Live ↓</button>
                        )}
                      </span>
                    </figcaption>
                  </figure>
                ))}
              </div>
              {viewItems.length > 2 && (
                <div className="row center">
                  <button className="btn" onClick={downloadAllPhotos} disabled={downloading}>
                    {downloading ? 'Mengunduh…' : `Unduh semua foto (${viewItems.length - 1}) ↓`}
                  </button>
                </div>
              )}
            </section>

            {liveFailed > 0 && result.isOwner && (
              <p className="admin-note">{liveFailed} klip Live gagal tersimpan · fotonya tetap aman</p>
            )}

            {result.clips.some(Boolean) && (
              <section className="card">
                <h2>◉ Live</h2>
                <p className="hint" style={{ margin: 0 }}>
                  Arahkan kursor (atau tekan lama di HP) ke foto berlabel LIVE di atas untuk memutarnya. Di bawah ini semua klip berputar di dalam frame.
                </p>
                {resultFrame ? (
                  <LiveStrip
                    photos={result.photos}
                    clips={result.clips}
                    frame={resultFrame}
                    filter={filterCss}
                    baseName={`ddaysbooth-${result.id.slice(0, 8)}`}
                  />
                ) : (
                  <p className="muted">FRAME HASIL INI SUDAH DIHAPUS — LIVE STRIP TIDAK TERSEDIA.</p>
                )}
              </section>
            )}

            {result.photos.length > 1 && (
              <section className="card">
                <h2>GIF</h2>
                <div className={resultFrame ? 'gif-pair' : 'gif-pair single'}>
                  {(resultFrame ? (['framed', 'photos'] as const) : (['photos'] as const)).map(key => {
                    const url = gifs[key];
                    const title = key === 'framed' ? 'Dalam frame' : 'Foto saja';
                    return (
                      <figure key={key} className={key === 'framed' ? 'gif-item framed' : 'gif-item'}>
                        <figcaption className="label">{title}</figcaption>
                        <div className="gif-box">
                          {url
                            // eslint-disable-next-line @next/next/no-img-element
                            ? <img src={url} alt={`GIF ${title.toLowerCase()}`} />
                            : <div className="gif-ph">{url === null ? 'Gagal membuat GIF.' : 'Membuat GIF…'}</div>}
                        </div>
                        <button
                          className="btn primary"
                          disabled={!url}
                          onClick={() => url && saveFile(url, `ddaysbooth-${result.id.slice(0, 8)}${key === 'framed' ? '-frame' : ''}.gif`)}
                        >
                          Unduh GIF ↓
                        </button>
                      </figure>
                    );
                  })}
                </div>
                <span className="label">Kecepatan</span>
                <div className="chips">
                  {GIF_SPEEDS.map(s => (
                    <button key={s.ms} className={gifDelay === s.ms ? 'chip active' : 'chip'} onClick={() => setGifDelay(s.ms)} aria-pressed={gifDelay === s.ms}>
                      {s.name}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {error && <p className="error">{error}</p>}

            {result.isOwner && (
              <section className="card">
                <h2>Bagikan</h2>
                <div className="share-row">
                  <button className={result.isPublic ? 'toggle on' : 'toggle'} onClick={togglePublic} disabled={busy} aria-pressed={result.isPublic}>
                    <span className="knob" />
                    {result.isPublic ? 'PUBLIK' : 'PRIVAT'}
                  </button>
                  <p className="hint" style={{ margin: 0 }}>
                    {result.isPublic ? 'Siapa pun yang punya link bisa melihat & mengunduh.' : 'Hanya kamu yang bisa melihat hasil ini.'}
                  </p>
                </div>
                {result.isPublic && (
                  <div className="share-link">
                    <input readOnly value={shareUrl} onFocus={e => e.currentTarget.select()} aria-label="Link publik" />
                    <button className="btn" onClick={copyLink}>{copied ? 'Tersalin ✓' : 'Salin link'}</button>
                    {canShare && <button className="btn" onClick={nativeShare}>Bagikan…</button>}
                  </div>
                )}
              </section>
            )}

            {result.isOwner && (
              <section className="card">
                <h2>Atur</h2>
                <span className="label">Bingkai</span>
                <div className="chips">
                  {customs.map(f => (
                    <button
                      key={f.id}
                      className={result.frame === frameRef(f) ? 'chip active' : 'chip'}
                      onClick={() => change({ frame: frameRef(f) })}
                      disabled={busy}
                      title={f.deleted ? `${f.name} · sudah tidak tersedia untuk foto baru` : `${f.name} · ${f.holes.length} lubang`}
                    >
                      {f.name}{f.deleted && ' (lama)'}
                    </button>
                  ))}
                  {isAdmin && <Link href="/admin/frames" className="chip add">⚙ Kelola frame</Link>}
                </div>
                <span className="label">Filter</span>
                <div className="chips">
                  {FILTERS.map(f => (
                    <button key={f.id} className={result.filter === f.id ? 'chip active' : 'chip'} onClick={() => change({ filter: f.id })} disabled={busy}>
                      {f.name}
                    </button>
                  ))}
                </div>
              </section>
            )}

            <div className="row center">
              <Link href="/" className="btn">← Beranda</Link>
              {result.isOwner
                ? <Link href="/booth" className="btn">Foto ulang</Link>
                : <Link href="/booth" className="btn">Buat fotomu</Link>}
              {result.isOwner && <button className="btn danger" onClick={removeResult} disabled={busy}>Hapus</button>}
            </div>
          </>
        )}
      </main>
      {open !== null && (
        <Lightbox items={viewItems} index={open} onIndex={setOpen} onClose={closeLightbox} onDownload={downloadItem} />
      )}
    </>
  );
}
