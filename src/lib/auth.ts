'use client';

import { useEffect, useState } from 'react';
import { api } from './api';
import type { Me } from './types';

let cached: Promise<Me | null> | null = null;

export function fetchMe(): Promise<Me | null> {
  return (cached ??= api<{ user: Me | null }>('/api/auth/me').then(r => r.user).catch(() => null));
}

/** undefined = sedang memuat, null = belum login. */
export function useMe() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    fetchMe().then(u => { if (alive) setMe(u); });
    return () => { alive = false; };
  }, []);
  return me;
}

export async function login(username: string, password: string) {
  await api('/api/auth/login', { method: 'POST', json: { username, password } });
  cached = null;
}

export async function register(username: string, password: string) {
  await api('/api/auth/register', { method: 'POST', json: { username, password } });
  cached = null;
}

export async function logout() {
  await api('/api/auth/logout', { method: 'POST' });
  cached = null;
}

/** Hanya izinkan redirect ke path internal (cegah open redirect). */
export const safeNext = (next: string | null) => (next && /^\/(?!\/)/.test(next) ? next : '/');
