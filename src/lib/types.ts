export type Session = {
  id: string;
  photos: string[];
  frame: FrameId;
  filter: FilterId;
  strip: string;
  at: number;
};

export type FrameId = 'yellow' | 'white' | 'black' | 'red';
export type FilterId = 'none' | 'bw' | 'warm' | 'cool';

export type Frame = { id: FrameId; name: string; bg: string; ink: string; stickers: [string, string] };
export type Filter = { id: FilterId; name: string; css: string };

export const SHOTS = 3;

export const FRAMES: Frame[] = [
  { id: 'yellow', name: 'KUNING', bg: '#ffe600', ink: '#000000', stickers: ['star', 'bolt'] },
  { id: 'white', name: 'PUTIH', bg: '#ffffff', ink: '#000000', stickers: ['heart', 'sparkle'] },
  { id: 'black', name: 'HITAM', bg: '#000000', ink: '#ffe600', stickers: ['star', 'sparkle'] },
  { id: 'red', name: 'MERAH', bg: '#ff2e2e', ink: '#000000', stickers: ['bolt', 'heart'] },
];

export const FILTERS: Filter[] = [
  { id: 'none', name: 'ASLI', css: 'none' },
  { id: 'bw', name: 'HITAM PUTIH', css: 'grayscale(1) contrast(1.2)' },
  { id: 'warm', name: 'HANGAT', css: 'sepia(.35) saturate(1.4) brightness(1.05)' },
  { id: 'cool', name: 'DINGIN', css: 'saturate(1.2) hue-rotate(-14deg) contrast(1.1)' },
];
