import 'server-only';
import { FILTERS, MAX_SHOTS, type FilterId, type FrameRef, type Result, type ResultSummary } from '@/lib/types';
import { UUID } from './sql';

const JPEG_PREFIX = 'data:image/jpeg;base64,';
const MAX_IMAGE = 1.5 * 1024 * 1024;

export type ResultRow = {
  id: string;
  username: string;
  user_id: string;
  frame: string;
  filter: string;
  photo_count: number;
  is_public: boolean;
  clips: (string | null)[] | null;
  created_at: Date;
  updated_at: Date;
};

/** Daftar URL klip Live yang valid (untuk dihapus dari Blob, dll). */
export const clipUrls = (r: Pick<ResultRow, 'clips'>) => (r.clips ?? []).filter((u): u is string => !!u);

/** URL klip harus berasal dari Blob store privat kita dan berada di folder hasil ini. */
export function validClipUrl(url: unknown, resultId: string): url is string {
  if (typeof url !== 'string') return false;
  try {
    const u = new URL(url);
    return u.protocol === 'https:'
      && u.hostname.endsWith('.private.blob.vercel-storage.com')
      && u.pathname.startsWith(`/live/${resultId}/`)
      && /\.(mp4|webm)$/.test(u.pathname);
  } catch {
    return false;
  }
}

/**
 * URL Blob privat tidak bisa dibuka browser, jadi klip disajikan lewat proxy kita
 * (yang memeriksa hak akses). `v` = potongan nama file acak → cache ikut berganti bila klip diganti.
 */
function clipProxyUrl(resultId: string, index: number, blobUrl: string) {
  const file = new URL(blobUrl).pathname.split('/').pop()!;
  const ext = file.endsWith('.mp4') ? 'mp4' : 'webm';
  return `/api/results/${resultId}/clip/${index}.${ext}?v=${file.replace(/\.\w+$/, '').slice(-10)}`;
}

const imgUrl = (id: string, key: string, v?: Date) =>
  `/api/results/${id}/image/${key}${v ? `?v=${new Date(v).getTime()}` : ''}`;

export const toSummary = (r: Pick<ResultRow, 'id' | 'is_public' | 'created_at' | 'updated_at'>): ResultSummary => ({
  id: r.id,
  isPublic: r.is_public,
  strip: imgUrl(r.id, 'strip', r.updated_at),
  at: new Date(r.created_at).getTime(),
});

export const toResult = (r: ResultRow, viewerId: string | undefined): Result => ({
  ...toSummary(r),
  owner: r.username,
  frame: r.frame as FrameRef,
  filter: r.filter as FilterId,
  isOwner: r.user_id === viewerId,
  photos: Array.from({ length: r.photo_count }, (_, i) => imgUrl(r.id, `p${i}`)),
  clips: Array.from({ length: r.photo_count }, (_, i) => {
    const url = r.clips?.[i];
    return url ? clipProxyUrl(r.id, i, url) : null;
  }),
});

/** Data URL JPEG → Buffer, atau pesan error. */
export function decodeJpeg(src: unknown, label: string): Buffer | string {
  if (typeof src !== 'string' || !src.startsWith(JPEG_PREFIX)) return `${label} harus JPEG.`;
  const buf = Buffer.from(src.slice(JPEG_PREFIX.length), 'base64');
  if (buf.length > MAX_IMAGE) return `${label} terlalu besar.`;
  if (buf.subarray(0, 3).toString('hex') !== 'ffd8ff') return `${label} bukan JPEG yang valid.`;
  return buf;
}

export const validFrame = (f: unknown): f is FrameRef =>
  typeof f === 'string' && f.startsWith('custom:') && UUID.test(f.slice(7));

export const validFilter = (f: unknown): f is FilterId => FILTERS.some(x => x.id === f);

export const MAX_PHOTOS = MAX_SHOTS;
export const IMAGE_KEY = /^(strip|p[0-9])$/;
