import type { Session } from './types';

const STORE = 'sessions';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('kilatbox', 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
  });
}

export const saveSession = (s: Session) => run('readwrite', st => st.put(s));
export const getSession = (id: string) => run<Session | undefined>('readonly', st => st.get(id));
export const allSessions = () => run<Session[]>('readonly', st => st.getAll());
export const deleteSession = (id: string) => run('readwrite', st => st.delete(id));
