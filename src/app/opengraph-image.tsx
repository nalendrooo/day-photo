import { ImageResponse } from 'next/og';
import { LOGO_DATA_URI } from '@/lib/brand';

export const alt = 'ddaysbooth — photobooth di browser';
export const size = { width: 768, height: 403 };
export const contentType = 'image/png';

/** Kartu pratinjau default (beranda & halaman lain): logo ddaysbooth di latar kertas. */
export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 28, background: '#f2f0e6', border: '10px solid #000' }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={LOGO_DATA_URI} width={560} height={(560 * 218) / 996} />
        <div style={{ display: 'flex', fontSize: 30, fontWeight: 700 }}>JEPRET. CETAK. SELESAI.</div>
      </div>
    ),
    size,
  );
}
