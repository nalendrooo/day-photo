import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'KILATBOX — PHOTOBOOTH',
  description: 'Photobooth brutalist yang berjalan 100% offline di browser.',
  icons: { icon: '/assets/favicon.svg' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
