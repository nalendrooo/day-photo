export type ImageFormat = 'jpg' | 'png';

const loadImg = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('Gambar tidak bisa dimuat.'));
    i.src = src;
  });

/** Picu unduhan file dari URL (http, data:, atau blob:). */
export function saveFile(href: string, filename: string) {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/**
 * Unduh file dari domain lain (mis. video Live di Vercel Blob). Atribut `download`
 * diabaikan browser untuk URL lintas domain, jadi file diambil dulu sebagai blob.
 */
export async function downloadRemote(url: string, filename: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Gagal mengunduh (${res.status}).`);
  const href = URL.createObjectURL(await res.blob());
  saveFile(href, filename);
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

/**
 * Unduh gambar sebagai `<baseName>.jpg|png`.
 * Bila `filter` (CSS filter) diisi, filter ikut "dibakar" ke file agar sama dengan yang terlihat di layar.
 */
export async function downloadImage(
  src: string,
  baseName: string,
  { filter, format = 'jpg' }: { filter?: string; format?: ImageFormat } = {},
) {
  const filename = `${baseName}.${format}`;
  const hasFilter = !!filter && filter !== 'none';
  // Sumber sudah JPEG: tanpa filter cukup unduh langsung.
  if (format === 'jpg' && !hasFilter && !src.startsWith('data:image/png')) return saveFile(src, filename);

  const img = await loadImg(src);
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext('2d')!;
  if (hasFilter) ctx.filter = filter!;
  ctx.drawImage(img, 0, 0);
  const blob = await new Promise<Blob | null>(r => c.toBlob(r, format === 'png' ? 'image/png' : 'image/jpeg', 0.92));
  if (!blob) return saveFile(src, filename);
  const url = URL.createObjectURL(blob);
  saveFile(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
