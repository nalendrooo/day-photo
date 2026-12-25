'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { errorMessage } from '@/lib/api';
import { login, register, safeNext } from '@/lib/auth';
import PasswordInput from './PasswordInput';

const PASSWORD_MIN = 8;

export default function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const next = safeNext(useSearchParams().get('next'));
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isRegister = mode === 'register';

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (isRegister && password.length < PASSWORD_MIN) return setError(`Password minimal ${PASSWORD_MIN} karakter.`);
    if (isRegister && password !== confirm) return setError('Konfirmasi password tidak sama.');
    setBusy(true);
    try {
      await (isRegister ? register : login)(username, password);
      location.assign(next); // muat ulang penuh agar status login di semua komponen ikut baru
    } catch (err) {
      setError(errorMessage(err, isRegister ? 'Gagal mendaftar.' : 'Gagal masuk.'));
      setBusy(false);
    }
  }

  const other = `${isRegister ? '/login' : '/register'}${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`;

  return (
    <section className="auth-shell">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="auth-logo" src="/assets/logo-ddaysbooth-susun.svg" alt="ddaysbooth" width={570} height={360} />
      <p className="auth-tagline">{isRegister ? 'Buat akun untuk menyimpan & membagikan strip fotomu.' : 'Masuk untuk lanjut jepret & lihat hasil fotomu.'}</p>
      <form className="card auth" onSubmit={onSubmit}>
        <h2>{isRegister ? 'Daftar' : 'Masuk'}</h2>
        <label className="field">
          <span className="label">Username</span>
          <input
            value={username}
            onChange={e => setUsername(e.target.value.toLowerCase().replace(/\s/g, ''))}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            minLength={3}
            maxLength={20}
            pattern="[a-z0-9_.]{3,20}"
            title="3–20 karakter: huruf kecil, angka, titik, atau garis bawah"
          />
        </label>
        <label className="field">
          <span className="label">Password</span>
          <PasswordInput
            value={password}
            onChange={e => setPassword(e.target.value)}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            required
            minLength={isRegister ? PASSWORD_MIN : undefined}
            maxLength={72}
          />
        </label>
        {isRegister && (
          <label className="field">
            <span className="label">Ulangi password</span>
            <PasswordInput value={confirm} onChange={e => setConfirm(e.target.value)} autoComplete="new-password" required />
          </label>
        )}
        {isRegister && <p className="hint">Username unik, 3–20 karakter (a–z, 0–9, titik, garis bawah). Password minimal 8 karakter.</p>}
        {error && <p className="error">{error}</p>}
        <div className="row">
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? 'Tunggu…' : isRegister ? 'Daftar →' : 'Masuk →'}
          </button>
          <Link href={other} className="btn">{isRegister ? 'Sudah punya akun' : 'Buat akun'}</Link>
        </div>
      </form>
    </section>
  );
}
