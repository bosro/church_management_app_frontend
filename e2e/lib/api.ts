import { env } from './env';
import { recordUrl } from './recorder';

export interface ApiResult { status: number; json: any; text: string; headers: Headers }

/** Minimal PostgREST/Supabase caller. `token` omitted => anonymous (anon key only). */
export async function sb(
  path: string,
  opts: { token?: string; method?: string; body?: unknown; headers?: Record<string, string>; role?: string; source?: 'api-probe' | 'api-check' } = {},
): Promise<ApiResult> {
  const method = opts.method ?? 'GET';
  const url = `${env.supabaseUrl}${path}`;
  const res = await fetch(url, {
    method,
    headers: {
      apikey: env.anonKey,
      Authorization: `Bearer ${opts.token ?? env.anonKey}`,
      'Content-Type': 'application/json',
      ...(opts.headers ?? {}),
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await res.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* not json */ }
  recordUrl(opts.source ?? 'api-check', opts.role ?? 'anon', method, url, res.status);
  return { status: res.status, json, text, headers: res.headers };
}
