import { api } from './api';
import type { AdminUser, ResultSummary } from './types';

export const listUsers = () => api<AdminUser[]>('/api/admin/users');
export const getUserDetail = (username: string) =>
  api<{ user: AdminUser; results: ResultSummary[] }>(`/api/admin/users/${encodeURIComponent(username)}`);

const DATE = new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
const DATETIME = new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const fmtDate = (t: number) => DATE.format(t);
export const fmtDateTime = (t: number) => DATETIME.format(t);
