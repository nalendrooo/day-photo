import { ImageResponse } from 'next/og';
import { LOGO_DATA_URI } from '@/lib/brand';
import { loadShared } from '@/lib/server/share';

export const alt = 'Strip foto ddaysbooth';
// 768×403 (1.91:1, desain dasar 1200×630 × k): PNG ±300 KB, aman di bawah batas ±600 KB WhatsApp.
const k = 0.64;
export const size = { width: 768, height: 403 };
export const contentType = 'image/png';

type Props = { params: Promise<{ id: string }> };

/** Kartu pratinjau 1200×630: teks di kiri, strip foto di kanan. Hasil privat → kartu umum tanpa foto. */
export default async function Image({ params }: Props) {
  const { id } = await params;
  const shared = await loadShared(id, true).catch(() => null);
  const strip = shared?.strip ? `data:image/jpeg;base64,${shared.strip.toString('base64')}` : null;

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: '#f2f0e6', border: `${16*k}px solid #000` }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: `0 ${56*k}px`, gap: 24*k }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={LOGO_DATA_URI} width={380 * k} height={(380 * 218) / 996 * k} />
          <div style={{ display: 'flex', flexDirection: 'column', fontSize: 84*k, fontWeight: 700, lineHeight: 0.95, letterSpacing: -2*k }}>
            <span>JEPRET.</span>
            <span>CETAK.</span>
            <span style={{ color: '#ff2e2e' }}>SELESAI.</span>
          </div>
          <div style={{ display: 'flex', fontSize: 32*k }}>
            {shared ? `@${shared.username} · ${shared.photoCount} foto` : 'Photobooth di browser'}
          </div>
        </div>
        {strip && (
          <div style={{ width: 470*k, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#ffe600', borderLeft: `${16*k}px solid #000` }}>
            {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
            <img src={strip} width={400 * k} height={560 * k} style={{ objectFit: 'contain' }} />
          </div>
        )}
      </div>
    ),
    size,
  );
}
