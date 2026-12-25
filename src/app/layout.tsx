import type { Metadata } from 'next';
import './globals.css';

// Dasar URL absolut untuk og:image dll. Di Vercel, tanpa SITE_URL Next memakai domain produksi otomatis.
const siteUrl = process.env.SITE_URL;

export const metadata: Metadata = {
  ...(siteUrl ? { metadataBase: new URL(siteUrl) } : {}),
  title: 'ddaysbooth — Photobooth',
  description: 'Photobooth brutalist di browser — jepret, cetak strip, simpan, dan bagikan.',
  icons: {
    icon: { url: '/assets/logo-ddaysbooth-susun.svg', type: 'image/svg+xml' },
    apple: '/assets/apple-touch-icon.png',
  },
  openGraph: { type: 'website', siteName: 'ddaysbooth' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
