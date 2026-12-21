import { FILTERS, FRAMES, SHOTS, type FilterId, type FrameId } from './types';

const W = 600;
const PAD = 36;
const GAP = 24;
const PW = W - PAD * 2;
const PH = Math.round((PW * 3) / 4);
const FOOT = 160;
const H = PAD + SHOTS * PH + (SHOTS - 1) * GAP + FOOT;
const BORDER = 6;

const loadImg = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });

const stickers: Record<string, HTMLImageElement> = {};
async function sticker(name: string) {
  return (stickers[name] ??= await loadImg(`/assets/stickers/${name}.svg`));
}

export function coverDraw(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLVideoElement,
  x: number, y: number, w: number, h: number,
) {
  const iw = img instanceof HTMLVideoElement ? img.videoWidth : img.naturalWidth;
  const ih = img instanceof HTMLVideoElement ? img.videoHeight : img.naturalHeight;
  const s = Math.max(w / iw, h / ih);
  const sw = w / s, sh = h / s;
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
}

export async function renderStrip(photos: string[], frameId: FrameId, filterId: FilterId): Promise<string> {
  const frame = FRAMES.find(f => f.id === frameId) ?? FRAMES[0];
  const filter = FILTERS.find(f => f.id === filterId) ?? FILTERS[0];
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = frame.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#000';
  ctx.lineWidth = BORDER * 2;
  ctx.strokeRect(0, 0, W, H);

  for (let i = 0; i < SHOTS; i++) {
    const y = PAD + i * (PH + GAP);
    ctx.fillStyle = '#000';
    ctx.fillRect(PAD + 8, y + 8, PW, PH); // hard shadow
    ctx.save();
    ctx.beginPath();
    ctx.rect(PAD, y, PW, PH);
    ctx.clip();
    ctx.filter = filter.css;
    if (photos[i]) coverDraw(ctx, await loadImg(photos[i]), PAD, y, PW, PH);
    else { ctx.fillStyle = '#ccc'; ctx.fillRect(PAD, y, PW, PH); }
    ctx.restore();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = BORDER;
    ctx.strokeRect(PAD, y, PW, PH);
  }

  ctx.fillStyle = frame.ink;
  ctx.textAlign = 'center';
  ctx.font = '900 46px "Arial Black", Impact, sans-serif';
  ctx.fillText('KILATBOX', W / 2, H - FOOT / 2 + 4);
  ctx.font = '700 20px "Courier New", monospace';
  ctx.fillText(
    new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase(),
    W / 2, H - FOOT / 2 + 38,
  );
  const [a, b] = await Promise.all(frame.stickers.map(sticker));
  ctx.drawImage(a, 24, H - FOOT + 36, 64, 64);
  ctx.drawImage(b, W - 88, H - FOOT + 36, 64, 64);

  return canvas.toDataURL('image/jpeg', 0.92);
}

export function grabFrame(video: HTMLVideoElement): string {
  const c = document.createElement('canvas');
  c.width = 960;
  c.height = 720;
  const ctx = c.getContext('2d')!;
  ctx.translate(c.width, 0);
  ctx.scale(-1, 1);
  coverDraw(ctx, video, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.92);
}
