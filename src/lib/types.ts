/** Hasil foto yang tersimpan di server. `strip` & `photos` berisi URL gambar. */
export type Result = {
  id: string;
  owner: string;
  frame: FrameRef;
  filter: FilterId;
  isPublic: boolean;
  isOwner: boolean;
  strip: string;
  photos: string[];
  /** URL video Live per foto (sejajar dengan `photos`); null = foto tanpa Live. */
  clips: (string | null)[];
  at: number;
};
export type ResultSummary = Pick<Result, 'id' | 'isPublic' | 'strip' | 'at'>;

export type Me = { username: string; role: 'user' | 'admin' };

/** Ringkasan user untuk halaman admin. */
export type AdminUser = {
  username: string;
  role: 'user' | 'admin';
  createdAt: number;
  results: number;
  publicResults: number;
  lastResultAt: number | null;
};

/** Referensi frame yang disimpan di hasil: `custom:<id frame>`. */
export type FrameRef = `custom:${string}`;
export const frameRef = (f: { id: string }): FrameRef => `custom:${f.id}`;

export type FilterId = 'none' | 'bw' | 'warm' | 'cool';

export type Rect = { x: number; y: number; w: number; h: number };
export type CustomFrame = {
  id: string;
  name: string;
  /** Grup untuk mengelompokkan pilihan frame; null = "Lainnya". */
  group: string | null;
  src: string;   // URL gambar PNG (/api/frames/<id>/image), atau data URL saat masih draft
  width: number;
  height: number;
  holes: Rect[]; // area transparan untuk foto (px gambar asli), urut atas→bawah
  shots: number[]; // pilihan jumlah foto yang boleh dipakai user, mis. [3, 6]
  at: number;
  /** Sudah dihapus admin (soft delete): tidak bisa dipilih lagi, tapi hasil lama tetap memakainya. */
  deleted?: boolean;
};
/** Frame + statistik pemakaian, untuk halaman admin. */
export type AdminFrame = CustomFrame & { uses: number; users: number };
/** Frame hasil olahan di browser, belum disimpan ke database. */
export type FrameDraft = Omit<CustomFrame, 'id' | 'at' | 'shots' | 'group'>;

export const OTHER_GROUP = 'Lainnya';

/** Kelompokkan frame per grup (urut abjad, "Lainnya" paling akhir); urutan frame di dalam grup tetap. */
export function groupFrames<T extends CustomFrame>(frames: T[]): { group: string; frames: T[] }[] {
  const map = new Map<string, T[]>();
  for (const f of frames) {
    const g = f.group || OTHER_GROUP;
    map.set(g, [...(map.get(g) ?? []), f]);
  }
  return [...map.entries()]
    .sort(([a], [b]) => (a === OTHER_GROUP ? 1 : b === OTHER_GROUP ? -1 : a.localeCompare(b, 'id')))
    .map(([group, frames]) => ({ group, frames }));
}
export type Filter = { id: FilterId; name: string; css: string };

export const MAX_SHOTS = 6; // batas foto per hasil

/** Pilihan jumlah foto yang ditawarkan saat admin mengunggah frame dengan n lubang. */
export function shotChoices(holes: number): number[] {
  const max = Math.min(holes, MAX_SHOTS);
  const set = new Set([3, 6, max].filter(n => n >= 1 && n <= max));
  return [...set].sort((a, b) => a - b);
}

/** Default bila frame belum punya pengaturan: isi semua lubang (maks MAX_SHOTS). */
export const defaultShots = (holes: number) => [Math.min(holes, MAX_SHOTS)];

export const FILTERS: Filter[] = [
  { id: 'none', name: 'ASLI', css: 'none' },
  { id: 'bw', name: 'HITAM PUTIH', css: 'grayscale(1) contrast(1.2)' },
  { id: 'warm', name: 'HANGAT', css: 'sepia(.35) saturate(1.4) brightness(1.05)' },
  { id: 'cool', name: 'DINGIN', css: 'saturate(1.2) hue-rotate(-14deg) contrast(1.1)' },
];
