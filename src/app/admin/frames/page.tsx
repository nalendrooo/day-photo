'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AdminGate from '@/components/AdminGate';
import FrameTryOn from '@/components/FrameTryOn';
import Header from '@/components/Header';
import Lightbox, { type LightboxItem } from '@/components/Lightbox';
import { errorMessage } from '@/lib/api';
import { createFrameDraft, listAllFrames, removeFrame, updateFrame, uploadFrame } from '@/lib/frame';
import { renderStrip } from '@/lib/strip';
import { groupFrames, shotChoices, type AdminFrame, type CustomFrame, type FrameDraft } from '@/lib/types';

const GROUP_LIST_ID = 'frame-groups';

/** Pratinjau frame dengan slot abu-abu (untuk draft maupun frame tersimpan). */
function usePreview(frame: CustomFrame | null, count: number) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!frame) { setSrc(null); return; }
    let alive = true;
    renderStrip([], frame, 'none', { count }).then(s => { if (alive) setSrc(s); }).catch(() => {});
    return () => { alive = false; };
  }, [frame, count]);
  return src;
}

/**
 * Gambar pratinjau + alat uji: ⤢ perbesar (pratinjau slot & PNG asli) dan 📷 tes kamera di dalam frame.
 * Dipakai untuk draft (sebelum disimpan) maupun frame tersimpan.
 */
function FramePreview({ frame, preview }: { frame: CustomFrame; preview: string | null }) {
  const [zoom, setZoom] = useState<number | null>(null);
  const [camera, setCamera] = useState(false);
  const closeZoom = useCallback(() => setZoom(null), []);
  const closeCamera = useCallback(() => setCamera(false), []);
  const items = useMemo<LightboxItem[]>(() => [
    ...(preview ? [{ src: preview, label: `${frame.name} · pratinjau slot`, detail: `${frame.holes.length} LUBANG` }] : []),
    { src: frame.src, label: `${frame.name} · PNG asli`, detail: 'AREA BERGARIS = TRANSPARAN', checker: true },
  ], [frame, preview]);

  return (
    <div className="frame-preview">
      <button type="button" className="browse-open" onClick={() => setZoom(0)} aria-label={`Perbesar frame ${frame.name}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {preview ? <img src={preview} alt="" /> : <span className="frame-ph" />}
        <span className="browse-zoom" aria-hidden="true">⤢</span>
      </button>
      <button type="button" className="browse-cam" onClick={() => setCamera(true)}>📷 Tes kamera</button>
      {zoom !== null && <Lightbox items={items} index={zoom} onIndex={setZoom} onClose={closeZoom} actions={[{ label: '📷 Tes kamera', onClick: () => { setZoom(null); setCamera(true); } }]} />}
      {camera && <FrameTryOn frame={frame} onClose={closeCamera} />}
    </div>
  );
}

function ShotPicker({ holes, value, onChange, disabled }: {
  holes: number; value: number[]; onChange: (v: number[]) => void; disabled?: boolean;
}) {
  const toggle = (n: number) => {
    const next = value.includes(n) ? value.filter(v => v !== n) : [...value, n].sort((a, b) => a - b);
    if (next.length) onChange(next); // minimal satu pilihan
  };
  return (
    <div className="chips">
      {shotChoices(holes).map(n => (
        <button key={n} type="button" className={value.includes(n) ? 'chip active' : 'chip'} onClick={() => toggle(n)} disabled={disabled} aria-pressed={value.includes(n)}>
          {value.includes(n) ? '☑' : '☐'} {n} foto
        </button>
      ))}
    </div>
  );
}

function shotHint(holes: number, shots: number[]) {
  const parts = shots.map(n =>
    n >= holes ? `${n} foto: tiap lubang foto berbeda` : `${n} foto: foto dipakai ulang di ${holes} lubang`,
  );
  return parts.join(' · ');
}

function FrameRow({ frame, onChange, onDelete }: {
  frame: AdminFrame; onChange: (f: CustomFrame) => void; onDelete: () => void;
}) {
  const preview = usePreview(frame, frame.holes.length);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(frame.name);
  const [group, setGroup] = useState(frame.group ?? '');
  const nameChanged = name.trim() !== frame.name;
  const groupChanged = group.trim() !== (frame.group ?? '');
  const infoChanged = nameChanged || groupChanged;

  async function save(patch: { shots?: number[]; name?: string; group?: string | null; deleted?: false }) {
    setBusy(true);
    setError(null);
    try {
      const updated = await updateFrame(frame.id, patch);
      onChange(updated);
      setName(updated.name);
      setGroup(updated.group ?? '');
    }
    catch (err) { setError(errorMessage(err, 'Gagal menyimpan.')); }
    finally { setBusy(false); }
  }

  return (
    <div className="frame-row">
      <FramePreview frame={frame} preview={preview} />
      <div className="frame-row-body">
        <form
          className="name-row auth"
          onSubmit={e => { e.preventDefault(); if (infoChanged && name.trim()) save({ name: name.trim(), group: group.trim() || null }); }}
        >
          <label className="field">
            <span className="label">Nama frame</span>
            <input value={name} onChange={e => setName(e.target.value)} maxLength={40} required disabled={busy} />
          </label>
          <label className="field">
            <span className="label">Grup</span>
            <input value={group} onChange={e => setGroup(e.target.value)} maxLength={30} list={GROUP_LIST_ID} placeholder="Tanpa grup (Lainnya)" disabled={busy} />
          </label>
          {infoChanged && (
            <div className="row">
              <button className="btn primary" type="submit" disabled={busy || !name.trim()}>Simpan</button>
              <button className="btn" type="button" onClick={() => { setName(frame.name); setGroup(frame.group ?? ''); }} disabled={busy}>Batal</button>
            </div>
          )}
        </form>
        <span className="muted">{frame.holes.length} LUBANG · {frame.width}×{frame.height}px</span>
        <span className="frame-usage">
          {frame.deleted && <b className="badge-deleted">DIHAPUS</b>}
          DIPAKAI <b>{frame.uses}</b> HASIL · <b>{frame.users}</b> PENGGUNA
        </span>
        <span className="label">Pilihan jumlah foto</span>
        <ShotPicker holes={frame.holes.length} value={frame.shots} onChange={shots => save({ shots })} disabled={busy} />
        <p className="hint">{shotHint(frame.holes.length, frame.shots)}</p>
        {error && <p className="error">{error}</p>}
        {frame.deleted ? (
          <>
            <p className="hint">Tersembunyi dari user. Hasil lama yang memakai frame ini tetap utuh.</p>
            <div><button className="btn" onClick={() => save({ deleted: false })} disabled={busy}>↺ Pulihkan frame</button></div>
          </>
        ) : (
          <div><button className="btn danger" onClick={onDelete} disabled={busy}>Hapus frame</button></div>
        )}
      </div>
    </div>
  );
}

export default function AdminFramesPage() {
  return <AdminGate><FramesManager /></AdminGate>;
}

function FramesManager() {
  const [frames, setFrames] = useState<AdminFrame[] | null>(null);
  const [draft, setDraft] = useState<FrameDraft | null>(null);
  const [name, setName] = useState('');
  const [group, setGroup] = useState('');
  const [shots, setShots] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Harus stabil antar-render agar pratinjau tidak dirender ulang terus-menerus.
  const draftFrame = useMemo<CustomFrame | null>(() => draft && { ...draft, id: 'draft', at: 0, shots: [], group: null }, [draft]);
  // Saran grup = grup yang sudah dipakai frame lain.
  const groups = useMemo(() => [...new Set((frames ?? []).map(f => f.group).filter((g): g is string => !!g))].sort(), [frames]);
  const draftPreview = usePreview(draftFrame, draft?.holes.length ?? 0);

  useEffect(() => {
    listAllFrames().then(setFrames).catch(() => setFrames([]));
  }, []);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const d = await createFrameDraft(file);
      setDraft(d);
      setName(''); // admin wajib memberi nama sendiri (nama file hanya jadi contoh)
      const choices = shotChoices(d.holes.length);
      setShots([choices[choices.length - 1]]);
    } catch (err) {
      setError(errorMessage(err, 'File frame tidak bisa diproses.'));
    }
  }

  async function submit() {
    if (!draft) return;
    if (!name.trim()) return setError('Beri nama frame terlebih dahulu.');
    setBusy(true);
    setError(null);
    try {
      const saved = await uploadFrame({ ...draft, name: name.trim(), group: group.trim() || null, shots });
      setFrames(f => [{ ...saved, uses: 0, users: 0 }, ...(f ?? [])]);
      setDraft(null);
    } catch (err) {
      setError(errorMessage(err, 'Gagal mengunggah frame.'));
    } finally {
      setBusy(false);
    }
  }

  async function del(f: AdminFrame) {
    const used = f.uses ? `

Dipakai ${f.uses} hasil dari ${f.users} pengguna — hasil tersebut tetap utuh.` : '';
    if (!confirm(`Hapus frame "${f.name}"? Frame tidak bisa dipilih lagi untuk foto baru.${used}`)) return;
    try {
      await removeFrame(f.id);
      setFrames(list => list?.map(x => (x.id === f.id ? { ...x, deleted: true } : x)) ?? null);
    } catch (err) {
      setError(errorMessage(err, 'Gagal menghapus frame.'));
    }
  }

  return (
    <>
      <Header tag="ADMIN · FRAME" />
      <main className="wrap">
        <section className="card">
          <h2>Unggah frame</h2>
          {!draft && (
            <>
              <p className="hint" style={{ margin: 0 }}>
                PNG dengan area <b>transparan</b> untuk tempat foto. Lubang dideteksi otomatis. Contoh: 2 strip berdampingan × 3 baris = 6 lubang,
                lalu izinkan <b>3 foto</b> (strip kembar) dan/atau <b>6 foto</b> (semua berbeda).
              </p>
              <div><button className="btn primary" onClick={() => fileRef.current?.click()}>Pilih file PNG…</button></div>
            </>
          )}
          <input ref={fileRef} type="file" accept="image/png,image/webp" hidden onChange={onFile} />
          {draft && (
            <div className="frame-row">
              {draftFrame && <FramePreview frame={draftFrame} preview={draftPreview} />}
              <div className="frame-row-body auth">
                <label className="field">
                  <span className="label">Nama frame *</span>
                  <input
                    value={name}
                    onChange={e => setName(e.target.value)}
                    maxLength={40}
                    placeholder={`mis. ${draft.name}`}
                    autoFocus
                    required
                  />
                </label>
                <label className="field">
                  <span className="label">Grup</span>
                  <input value={group} onChange={e => setGroup(e.target.value)} maxLength={30} list={GROUP_LIST_ID} placeholder="mis. Ulang tahun · kosong = Lainnya" />
                </label>
                <span className="muted">{draft.holes.length} LUBANG TERDETEKSI · {draft.width}×{draft.height}px</span>
                <span className="label">User boleh memilih</span>
                <ShotPicker holes={draft.holes.length} value={shots} onChange={setShots} disabled={busy} />
                <p className="hint">{shotHint(draft.holes.length, shots)}</p>
                <div className="row">
                  <button className="btn" onClick={() => setDraft(null)} disabled={busy}>Batal</button>
                  <button className="btn primary" onClick={submit} disabled={busy || !shots.length || !name.trim()}>
                    {busy ? 'Mengunggah…' : 'Simpan frame'}
                  </button>
                </div>
              </div>
            </div>
          )}
          {error && <p className="error">{error}</p>}
        </section>

        {[
          { title: 'Frame aktif', list: frames?.filter(f => !f.deleted), empty: 'BELUM ADA FRAME.' },
          { title: 'Frame dihapus', list: frames?.filter(f => f.deleted), empty: null },
        ].map(({ title, list, empty }) => (list === undefined || list.length || empty) && (
          <section className="card" key={title}>
            <h2>{title}{list?.length ? ` (${list.length})` : ''}</h2>
            {list === undefined ? <div className="spinner" /> : list.length === 0 ? (
              <p className="muted">{empty}</p>
            ) : groupFrames(list).map(g => (
              <div key={g.group} className="frame-group">
                <h3 className="frame-group-title">{g.group} <small>({g.frames.length})</small></h3>
                {g.frames.map(f => (
                  <FrameRow
                    key={f.id}
                    frame={f}
                    // `deleted` ikut respons server (hilang bila dipulihkan); statistik pemakaian dipertahankan.
                    onChange={nf => setFrames(l => l?.map(x => (x.id === nf.id ? { ...nf, uses: x.uses, users: x.users } : x)) ?? null)}
                    onDelete={() => del(f)}
                  />
                ))}
              </div>
            ))}
          </section>
        ))}
        <datalist id={GROUP_LIST_ID}>
          {groups.map(g => <option key={g} value={g} />)}
        </datalist>
      </main>
    </>
  );
}
