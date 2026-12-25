'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Header from '@/components/Header';
import { errorMessage } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { listFrames } from '@/lib/frame';
import { encodeClip, LiveBuffer, liveSupported, uploadClip } from '@/lib/live';
import { createResult, normalizePhoto } from '@/lib/session';
import { drawLiveSlot, grabFrame, loadFrameImage, photoMap, renderStrip, stripLayout } from '@/lib/strip';
import { groupFrames, type CustomFrame } from '@/lib/types';

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const defaultCount = (f: CustomFrame) => f.shots[f.shots.length - 1];
const shotLabel = (f: CustomFrame) => `${f.shots.join(' / ')} FOTO`;

const readFile = (f: File) =>
  new Promise<string>((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result as string);
    fr.onerror = () => rej(new Error('File tidak bisa dibaca.'));
    fr.readAsDataURL(f);
  });

type Phase = 'idle' | 'shooting' | 'review' | 'saving';

const TIMERS = [0, 3, 5] as const; // 0 = instan (langsung jepret)
type Timer = (typeof TIMERS)[number];
const TIMER_KEY = 'dayphoto:timer';
const LIVE_KEY = 'dayphoto:live';

export default function Booth() {
  const router = useRouter();
  const me = useMe();

  const [step, setStep] = useState<'pick' | 'shoot'>('pick');
  const [frames, setFrames] = useState<CustomFrame[] | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [count0, setCount0] = useState(3); // jumlah foto pilihan user

  const [phase, setPhase] = useState<Phase>('idle');
  const [shots, setShots] = useState<string[]>([]);
  const [count, setCount] = useState<number | null>(null);
  const [timer, setTimer] = useState<Timer>(3); // detik hitung mundur sebelum tiap jepretan

  // Ingat pilihan timer di perangkat ini (kenyamanan saja; aman bila storage tidak tersedia).
  useEffect(() => {
    try {
      const raw = localStorage.getItem(TIMER_KEY);
      const saved = raw === null ? NaN : Number(raw); // Number(null) = 0 → jangan dianggap "instan"
      if ((TIMERS as readonly number[]).includes(saved)) setTimer(saved as Timer);
    } catch { /* storage diblokir */ }
  }, []);

  function chooseTimer(t: Timer) {
    setTimer(t);
    try { localStorage.setItem(TIMER_KEY, String(t)); } catch { /* storage diblokir */ }
  }
  const [flash, setFlash] = useState(false);
  const [camError, setCamError] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [retakeIndex, setRetakeIndex] = useState<number | null>(null); // foto yang sedang diulang

  // ---- Live Photo (liveOk = browser mendukung perekaman video dari kanvas)
  const [liveOn, setLiveOn] = useState(false);
  const [liveOk, setLiveOk] = useState(false);
  const bufferRef = useRef<LiveBuffer | null>(null);
  const clipJobs = useRef<(Promise<Blob | null> | undefined)[]>([]);

  useEffect(() => {
    const ok = liveSupported();
    setLiveOk(ok);
    let on = ok;
    try { if (localStorage.getItem(LIVE_KEY) === '0') on = false; } catch { /* storage diblokir */ }
    setLiveOn(on);
  }, []);

  function toggleLive() {
    setLiveOn(v => {
      try { localStorage.setItem(LIVE_KEY, v ? '0' : '1'); } catch { /* storage diblokir */ }
      return !v;
    });
  }

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Dibaca oleh loop animasi tanpa harus me-restart loop.
  const live = useRef<{ base: HTMLImageElement | null; overlay: HTMLImageElement | null; frame: CustomFrame | null; slots: number[] }>({
    base: null, overlay: null, frame: null, slots: [],
  });

  const frame = frames?.find(f => f.id === selectedId) ?? frames?.[0] ?? null;
  const total = frame ? (frame.shots.includes(count0) ? count0 : defaultCount(frame)) : 0;
  const reviewing = phase === 'review' || phase === 'saving';
  const canChangeFrame = phase === 'idle' || phase === 'review';
  const retaking = retakeIndex !== null;
  const inReview = reviewing || retaking; // tetap tampil sebagai "tinjauan" selama mengulang satu foto
  const canTweak = phase === 'idle' || phase === 'review'; // timer & Live bisa diatur

  // Lubang yang akan diisi foto berikutnya (bisa >1, mis. strip kembar) → tampilkan kamera live di sana.
  // Saat mengulang satu foto: lubang milik foto itu.
  const liveSlots = useMemo(() => {
    if (!frame) return [];
    if (retakeIndex !== null) {
      return photoMap(frame.holes, shots.length).flatMap((p, i) => (p === retakeIndex ? [i] : []));
    }
    if (reviewing || shots.length >= total) return [];
    return photoMap(frame.holes, total).flatMap((p, i) => (p === shots.length ? [i] : []));
  }, [frame, reviewing, shots.length, total, retakeIndex]);
  live.current.frame = frame;
  live.current.slots = liveSlots;

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
  }, []);

  // ---- Wajib login
  useEffect(() => {
    if (me === null) router.replace('/login?next=/booth');
  }, [me, router]);

  // ---- Daftar frame dari server
  useEffect(() => {
    listFrames().then(setFrames).catch(() => setFrames([]));
    // Datang dari "Jelajahi frame" di beranda: /booth?frame=<id> → frame itu langsung terpilih.
    const wanted = new URLSearchParams(location.search).get('frame');
    if (wanted) setSelectedId(wanted);
  }, []);

  // ---- Thumbnail tiap frame (lubang kosong abu-abu)
  useEffect(() => {
    if (!frames) return;
    let alive = true;
    for (const f of frames) {
      if (thumbs[f.id]) continue;
      renderStrip([], f, 'none', { count: 0 })
        .then(src => { if (alive) setThumbs(t => ({ ...t, [f.id]: src })); })
        .catch(() => {});
    }
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frames]);

  // ---- Kamera hanya menyala di langkah jepret
  useEffect(() => {
    if (step !== 'shoot' || !me) return;
    let alive = true;
    setCamError(false);
    if (!navigator.mediaDevices) { setCamError(true); return; }
    navigator.mediaDevices
      .getUserMedia({ video: { width: 1280, height: 960, facingMode: 'user' }, audio: false })
      .then(s => {
        if (!alive) { s.getTracks().forEach(t => t.stop()); return; }
        streamRef.current = s;
        if (videoRef.current) videoRef.current.srcObject = s;
      })
      .catch(() => alive && setCamError(true));
    return () => { alive = false; stopCamera(); };
  }, [step, me, stopCamera]);

  // ---- Live: penyangga frame kamera berjalan selama di langkah jepret & Live aktif
  useEffect(() => {
    if (step !== 'shoot' || !liveOn || !videoRef.current) return;
    const buf = new LiveBuffer(videoRef.current);
    bufferRef.current = buf;
    buf.start();
    return () => { buf.stop(); bufferRef.current = null; };
  }, [step, liveOn]);

  // ---- Render ulang strip dasar setiap foto bertambah / frame diganti
  useEffect(() => {
    if (step !== 'shoot' || !frame) return;
    let alive = true;
    (async () => {
      const [src, overlay] = await Promise.all([
        // Saat tinjauan: render persis seperti yang akan disimpan (jumlah = foto yang diambil).
        renderStrip(shots, frame, 'none', { count: reviewing ? shots.length : total }),
        loadFrameImage(frame),
      ]);
      const img = new Image();
      img.src = src;
      await img.decode();
      if (!alive) return;
      live.current.base = img;
      live.current.overlay = overlay;
    })().catch(() => {});
    return () => { alive = false; };
  }, [step, shots, frame, reviewing, total]);

  // ---- Loop pratinjau: strip dasar + kamera live di lubang berikutnya
  useEffect(() => {
    if (step !== 'shoot') return;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const canvas = canvasRef.current;
      const { base, overlay, frame: f, slots } = live.current;
      if (!canvas || !base || !f) return;
      const layout = stripLayout(f);
      if (canvas.width !== layout.width) canvas.width = layout.width;
      if (canvas.height !== layout.height) canvas.height = layout.height;
      if (base.naturalWidth !== layout.width || base.naturalHeight !== layout.height) return; // frame baru masih dimuat
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(base, 0, 0);
      const video = videoRef.current;
      if (video) for (const i of slots) if (layout.slots[i]) drawLiveSlot(ctx, video, f, overlay, layout.slots[i]);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [step]);

  async function shoot() {
    const video = videoRef.current;
    if (!streamRef.current || !video) return;
    setPhase('shooting');
    setSaveError(null);
    const taken: string[] = [];
    setShots([]);
    clipJobs.current = [];
    let encodeChain: Promise<unknown> = Promise.resolve();
    for (let i = 0; i < total; i++) {
      for (let n = timer; n > 0; n--) { setCount(n); await sleep(1000); }
      setCount(null);
      const t = performance.now();
      taken.push(grabFrame(video));
      // Live: ambil 1.5 dtk sebelum + sesudah jepretan, lalu encode berurutan di latar belakang.
      const buf = bufferRef.current;
      if (liveOn && buf) {
        const frames = buf.capture(t);
        const job = encodeChain.then(async () => encodeClip(await frames)).catch(() => null);
        encodeChain = job;
        clipJobs.current[i] = job;
      }
      setShots([...taken]);
      setFlash(true); await sleep(60); setFlash(false);
      await sleep(500);
    }
    setPhase('review');
  }

  /** Alternatif kamera: pakai foto dari galeri (maks sebanyak jumlah foto yang dipilih). */
  async function onFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []).slice(0, total);
    e.target.value = '';
    if (!files.length) return;
    setSaveError(null);
    try {
      setShots(await Promise.all(files.map(async f => normalizePhoto(await readFile(f)))));
      clipJobs.current = []; // foto galeri tidak punya klip Live
      setPhase('review');
    } catch (err) {
      setSaveError(errorMessage(err, 'Foto tidak bisa dibaca.'));
    }
  }

  function retake() {
    setShots([]);
    clipJobs.current = [];
    setSaveError(null);
    setPhase('idle');
  }

  /** Ulangi satu foto saja (dengan timer & Live yang sama); foto lain tetap. */
  async function retakeOne(i: number) {
    const video = videoRef.current;
    if (!streamRef.current || !video || phase !== 'review') return;
    setRetakeIndex(i);
    setPhase('shooting');
    setSaveError(null);
    for (let n = timer; n > 0; n--) { setCount(n); await sleep(1000); }
    setCount(null);
    const t = performance.now();
    const photo = grabFrame(video);
    const buf = bufferRef.current;
    // Klip lama foto ini dibuang; foto dari galeri yang diulang dengan kamera kini ikut punya Live.
    clipJobs.current[i] = liveOn && buf ? buf.capture(t).then(encodeClip).catch(() => null) : undefined;
    setShots(s => s.map((p, k) => (k === i ? photo : p)));
    setFlash(true); await sleep(60); setFlash(false);
    await sleep(300);
    setRetakeIndex(null);
    setPhase('review');
  }

  async function save() {
    if (!frame) return;
    setPhase('saving');
    setSaveError(null);
    let id: string;
    try {
      id = await createResult(shots, frame);
    } catch (err) {
      setSaveError(errorMessage(err, 'Gagal menyimpan hasil. Coba lagi.'));
      setPhase('review');
      return;
    }
    // Hasil sudah tersimpan; klip Live menyusul. Gagal upload klip tidak membatalkan hasil.
    const jobs = clipJobs.current.slice(0, shots.length);
    let failed = 0;
    for (let i = 0; i < jobs.length; i++) {
      if (!jobs[i]) continue;
      setSaveStatus(`Menyimpan Live ${i + 1}/${jobs.length}…`);
      try {
        const clip = await jobs[i];
        if (clip) await uploadClip(id, i, clip);
        else failed++;
      } catch (err) {
        console.error('Upload klip Live gagal', err);
        failed++;
      }
    }
    stopCamera();
    router.push(`/result/${id}${failed ? `?live_gagal=${failed}` : ''}`);
  }

  function selectFrame(f: CustomFrame) {
    setSelectedId(f.id);
    setCount0(c => (f.shots.includes(c) ? c : defaultCount(f)));
  }

  // Pilihan jumlah foto (hanya tampil bila frame punya >1 pilihan). Dikunci setelah mulai jepret.
  const countChips = frame && frame.shots.length > 1 && (
    <>
      <span className="label">Jumlah foto</span>
      <div className="chips">
        {frame.shots.map(n => (
          <button key={n} className={n === total ? 'chip active' : 'chip'} onClick={() => setCount0(n)} disabled={phase !== 'idle'} aria-pressed={n === total}>
            {n} foto
          </button>
        ))}
      </div>
      <p className="hint" style={{ margin: 0 }}>
        {total < frame.holes.length
          ? `Tiap foto dipakai ulang mengisi ${frame.holes.length} lubang (mis. strip kembar).`
          : 'Tiap lubang diisi foto yang berbeda.'}
      </p>
    </>
  );

  const groups = useMemo(() => groupFrames(frames ?? []), [frames]);
  // Judul grup hanya ditampilkan bila ada lebih dari satu grup.
  const showGroups = groups.length > 1;

  const frameChips = frames && (
    <div className="chip-groups">
      {groups.map(g => (
        <div key={g.group} className="chip-group">
          {showGroups && <span className="chip-group-title">{g.group}</span>}
          <div className="chips">
            {g.frames.map(f => (
              <button
                key={f.id}
                className={f.id === frame?.id ? 'chip active' : 'chip'}
                onClick={() => selectFrame(f)}
                disabled={!canChangeFrame}
                title={`${f.name} · ${shotLabel(f)}`}
              >
                {f.name}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <>
      <Header tag="BOOTH" />
      <main className="wrap wide">
        {step === 'pick' && (
          <section className="card">
            <h2>1. Pilih frame</h2>
            {frames === null && <div className="spinner" aria-label="Memuat" />}
            {frames?.length === 0 && (
              <div className="empty">
                <p className="muted">BELUM ADA FRAME.</p>
                {me?.role === 'admin'
                  ? <Link href="/admin/frames" className="btn primary">Unggah frame pertama →</Link>
                  : <p className="hint" style={{ margin: 0 }}>Admin belum mengunggah frame. Coba lagi nanti.</p>}
              </div>
            )}
            {frames && frames.length > 0 && (
              <>
                {groups.map(g => (
                <div key={g.group} className="frame-group">
                {showGroups && <h3 className="frame-group-title">{g.group} <small>({g.frames.length})</small></h3>}
                <div className="frame-grid">
                  {g.frames.map(f => (
                    <button
                      key={f.id}
                      className={f.id === frame?.id ? 'frame-card active' : 'frame-card'}
                      onClick={() => selectFrame(f)}
                      onDoubleClick={() => { selectFrame(f); setStep('shoot'); }}
                      aria-pressed={f.id === frame?.id}
                    >
                      {thumbs[f.id]
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={thumbs[f.id]} alt="" />
                        : <span className="frame-ph" />}
                      <span className="frame-name">{f.name}</span>
                      <span className="frame-meta">{shotLabel(f)}</span>
                    </button>
                  ))}
                </div>
                </div>
                ))}
                {countChips}
              </>
            )}
            <div className="row">
              <Link href="/" className="btn">← Kembali</Link>
              {frame && (
                <button className="btn primary" onClick={() => setStep('shoot')} disabled={!me}>
                  Pakai {frame.name} · {total} foto →
                </button>
              )}
            </div>
          </section>
        )}

        {step === 'shoot' && frame && (
          <div className="booth-grid">
            <div className="booth-main">
              <div className="viewfinder">
                <video ref={videoRef} autoPlay playsInline muted />
                {count !== null && <div className="countdown">{count}</div>}
                <div className={flash ? 'flash on' : 'flash'} />
                {!camError && (
                  <span className="shot-badge">
                    {retaking
                      ? `ULANG FOTO ${retakeIndex! + 1}`
                      : reviewing ? 'SELESAI' : `FOTO ${Math.min(shots.length + 1, total)}/${total}`}
                  </span>
                )}
                {!camError && liveOn && <span className="live-badge" title="Live Photo aktif">◉ LIVE</span>}
                {camError && (
                  <div className="cam-error">Kamera tidak bisa dipakai. Izinkan akses kamera, atau pakai tombol Unggah foto.</div>
                )}
              </div>
              {saveError && <p className="error">{saveError}</p>}
              {phase !== 'saving' && (
                <div className="timer-row" role="group" aria-label="Timer sebelum tiap jepretan">
                  {liveOk && (
                    <button
                      className={liveOn ? 'live-toggle on' : 'live-toggle'}
                      onClick={toggleLive}
                      disabled={!canTweak}
                      aria-pressed={liveOn}
                      title={liveOn ? 'Live Photo aktif: tiap foto ikut merekam ±3 detik video' : 'Live Photo mati'}
                    >
                      ◉ LIVE {liveOn ? 'ON' : 'OFF'}
                    </button>
                  )}
                  <span className="label">⏱ Timer</span>
                  <div className="chips">
                    {TIMERS.map(t => (
                      <button
                        key={t}
                        className={timer === t ? 'chip active' : 'chip'}
                        onClick={() => chooseTimer(t)}
                        disabled={!canTweak}
                        aria-pressed={timer === t}
                      >
                        {t === 0 ? 'Instan' : `${t} detik`}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="row">
                {!inReview && (
                  <>
                    <button className="btn" onClick={() => setStep('pick')} disabled={phase !== 'idle'}>← Ganti frame</button>
                    <button className="btn primary" onClick={shoot} disabled={phase !== 'idle' || camError}>
                      {phase === 'shooting' ? 'Bersiap…' : `Jepret ${total}×!`}
                    </button>
                    <button className="btn" onClick={() => fileRef.current?.click()} disabled={phase !== 'idle'}>
                      Unggah foto
                    </button>
                    <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={onFiles} />
                  </>
                )}
                {inReview && (
                  <>
                    <button className="btn" onClick={retake} disabled={phase !== 'review'}>↺ Ulangi semua</button>
                    <button className="btn primary" onClick={save} disabled={phase !== 'review'}>
                      {phase === 'saving' ? (saveStatus ?? 'Menyimpan…') : 'Simpan →'}
                    </button>
                  </>
                )}
              </div>
              {inReview && shots.length > 0 && (
                <div className="retake-box">
                  <span className="label">Ulangi satu foto</span>
                  <div className="retake-grid">
                    {shots.map((src, i) => (
                      <figure key={i} className={retakeIndex === i ? 'retake-item active' : 'retake-item'}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt={`Foto ${i + 1}`} />
                        <button
                          onClick={() => retakeOne(i)}
                          disabled={phase !== 'review' || camError}
                          aria-label={`Ulangi foto ${i + 1}`}
                        >
                          {retakeIndex === i ? (count ?? '…') : `↺ ${i + 1}`}
                        </button>
                      </figure>
                    ))}
                  </div>
                  <p className="hint" style={{ margin: 0 }}>Foto yang diulang memakai timer{liveOn ? ' & Live' : ''} yang sedang dipilih. Foto lain tidak berubah.</p>
                </div>
              )}
              {!inReview && <p className="hint" style={{ margin: 0 }}>Unggah foto: pilih sampai {total} foto dari galeri.</p>}
            </div>

            <aside className="booth-side">
              <canvas ref={canvasRef} className="preview" aria-label="Strip foto" />
              <span className="label">Frame</span>
              {frameChips}
              {countChips}
              {reviewing && shots.length !== total && (
                <p className="hint">
                  Frame ini diatur untuk {total} foto, kamu punya {shots.length}.
                  {shots.length < total ? ' Foto akan dipakai ulang.' : ' Sebagian foto tidak terpakai.'} Tekan Ulangi untuk menggantinya.
                </p>
              )}
              {!canChangeFrame && <p className="hint">Frame bisa diganti setelah jepretan selesai.</p>}
            </aside>
          </div>
        )}
      </main>
    </>
  );
}
