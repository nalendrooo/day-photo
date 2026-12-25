'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import AdminGate from '@/components/AdminGate';
import Header from '@/components/Header';
import { errorMessage } from '@/lib/api';
import { createFrameDraft, listFrames, removeFrame, updateFrame, uploadFrame } from '@/lib/frame';
import { renderStrip } from '@/lib/strip';
import { shotChoices, type CustomFrame, type FrameDraft } from '@/lib/types';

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
  frame: CustomFrame; onChange: (f: CustomFrame) => void; onDelete: () => void;
}) {
  const preview = usePreview(frame, frame.holes.length);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(frame.name);
  const nameChanged = name.trim() !== frame.name;

  async function save(patch: { shots?: number[]; name?: string }) {
    setBusy(true);
    setError(null);
    try {
      const updated = await updateFrame(frame.id, patch);
      onChange(updated);
      setName(updated.name);
    }
    catch (err) { setError(errorMessage(err, 'Gagal menyimpan.')); }
    finally { setBusy(false); }
  }

  return (
    <div className="frame-row">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {preview ? <img src={preview} alt="" /> : <span className="frame-ph" />}
      <div className="frame-row-body">
        <form
          className="name-row auth"
          onSubmit={e => { e.preventDefault(); if (nameChanged && name.trim()) save({ name: name.trim() }); }}
        >
          <label className="field">
            <span className="label">Nama frame</span>
            <input value={name} onChange={e => setName(e.target.value)} maxLength={40} required disabled={busy} />
          </label>
          {nameChanged && (
            <div className="row">
              <button className="btn primary" type="submit" disabled={busy || !name.trim()}>Simpan nama</button>
              <button className="btn" type="button" onClick={() => setName(frame.name)} disabled={busy}>Batal</button>
            </div>
          )}
        </form>
        <span className="muted">{frame.holes.length} LUBANG · {frame.width}×{frame.height}px</span>
        <span className="label">Pilihan jumlah foto</span>
        <ShotPicker holes={frame.holes.length} value={frame.shots} onChange={shots => save({ shots })} disabled={busy} />
        <p className="hint">{shotHint(frame.holes.length, frame.shots)}</p>
        {error && <p className="error">{error}</p>}
        <div><button className="btn danger" onClick={onDelete} disabled={busy}>Hapus frame</button></div>
      </div>
    </div>
  );
}

export default function AdminFramesPage() {
  return <AdminGate><FramesManager /></AdminGate>;
}

function FramesManager() {
  const [frames, setFrames] = useState<CustomFrame[] | null>(null);
  const [draft, setDraft] = useState<FrameDraft | null>(null);
  const [name, setName] = useState('');
  const [shots, setShots] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Harus stabil antar-render agar pratinjau tidak dirender ulang terus-menerus.
  const draftFrame = useMemo<CustomFrame | null>(() => draft && { ...draft, id: 'draft', at: 0, shots: [] }, [draft]);
  const draftPreview = usePreview(draftFrame, draft?.holes.length ?? 0);

  useEffect(() => {
    listFrames().then(setFrames).catch(() => setFrames([]));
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
      const saved = await uploadFrame({ ...draft, name: name.trim(), shots });
      setFrames(f => [saved, ...(f ?? [])]);
      setDraft(null);
    } catch (err) {
      setError(errorMessage(err, 'Gagal mengunggah frame.'));
    } finally {
      setBusy(false);
    }
  }

  async function del(f: CustomFrame) {
    if (!confirm(`Hapus frame "${f.name}" untuk semua user?`)) return;
    try {
      await removeFrame(f.id);
      setFrames(list => list?.filter(x => x.id !== f.id) ?? null);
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
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {draftPreview ? <img src={draftPreview} alt="Pratinjau frame" /> : <span className="frame-ph" />}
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

        <section className="card">
          <h2>Frame tersimpan</h2>
          {frames === null ? <div className="spinner" /> : frames.length === 0 ? (
            <p className="muted">BELUM ADA FRAME.</p>
          ) : frames.map(f => (
            <FrameRow
              key={f.id}
              frame={f}
              onChange={nf => setFrames(list => list?.map(x => (x.id === nf.id ? nf : x)) ?? null)}
              onDelete={() => del(f)}
            />
          ))}
        </section>
      </main>
    </>
  );
}
