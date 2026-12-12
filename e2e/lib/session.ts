import fs from 'node:fs';
import { authFile, RoleName } from './env';

export interface Session { token: string; userId: string; email?: string }

/** Reads the Supabase session saved by the login setup (no extra logins needed). */
export function getSession(role: RoleName): Session | null {
  const f = authFile(role);
  if (!fs.existsSync(f)) return null;
  try {
    const state = JSON.parse(fs.readFileSync(f, 'utf8'));
    for (const o of state.origins ?? []) {
      for (const item of o.localStorage ?? []) {
        if (/^sb-.*-auth-token$/.test(item.name)) {
          const v = JSON.parse(item.value);
          const s = v.currentSession ?? v;
          if (s?.access_token) return { token: s.access_token, userId: s.user?.id, email: s.user?.email };
        }
      }
    }
  } catch { /* fallthrough */ }
  return null;
}

export interface E2EContext {
  churchId?: string;
  slug?: string;
  ids: Record<string, string>;
}
export function getContext(): E2EContext {
  try { return JSON.parse(fs.readFileSync(authFile('context'), 'utf8')); } catch { return { ids: {} }; }
}
