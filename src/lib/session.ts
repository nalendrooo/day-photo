import { saveSession } from './db';
import { renderStrip } from './strip';
import type { Session } from './types';

export async function createSession(photos: string[]): Promise<Session> {
  const id = crypto.randomUUID();
  const s: Session = {
    id, photos, frame: 'yellow', filter: 'none', at: Date.now(),
    strip: await renderStrip(photos, 'yellow', 'none'),
  };
  await saveSession(s);
  return s;
}
