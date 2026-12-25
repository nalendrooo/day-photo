import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Day Photo — Photobooth',
  description: 'Photobooth brutalist di browser — jepret, cetak strip, simpan, dan bagikan.',
  icons: { icon: '/assets/favicon.svg' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
