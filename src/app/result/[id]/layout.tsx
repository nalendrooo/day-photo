import type { Metadata } from 'next';
import { loadShared } from '@/lib/server/share';

type Props = { params: Promise<{ id: string }> };

/** Judul & deskripsi untuk pratinjau link. Gambarnya dari opengraph-image.tsx di folder ini. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const shared = await loadShared(id).catch(() => null);
  if (!shared) {
    return {
      title: 'Hasil foto — ddaysbooth',
      description: 'Hasil ini privat atau tidak ditemukan.',
      robots: { index: false },
    };
  }
  const title = `Strip foto @${shared.username} — ddaysbooth`;
  const description = `${shared.photoCount} foto dari photobooth ddaysbooth. Lihat & unduh stripnya di sini.`;
  return {
    title,
    description,
    openGraph: { type: 'website', siteName: 'ddaysbooth', title, description },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default function ResultLayout({ children }: { children: React.ReactNode }) {
  return children;
}
