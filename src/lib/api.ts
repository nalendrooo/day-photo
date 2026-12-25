export class ApiError extends Error {
  constructor(message: string, public status = 0) { super(message); }
}

/** fetch JSON ke API sendiri; melempar ApiError berisi pesan dari server. */
export async function api<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(url, {
    cache: 'no-store',
    ...rest,
    ...(json !== undefined && {
      body: JSON.stringify(json),
      headers: { 'Content-Type': 'application/json', ...rest.headers },
    }),
  });
  if (!res.ok) {
    const msg = await res.json().then(j => j?.error as string | undefined).catch(() => undefined);
    throw new ApiError(msg ?? `Server error (${res.status}).`, res.status);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export const errorMessage = (err: unknown, fallback: string) =>
  err instanceof Error && (err instanceof ApiError || err.name === 'FrameError') ? err.message : fallback;
