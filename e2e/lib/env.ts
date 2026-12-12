import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

export type RoleName = 'church_admin' | 'member' | 'super_admin' | 'staff';

const clean = (v?: string) => (v ?? '').trim();

export const env = {
  baseUrl: clean(process.env.BASE_URL || 'https://web.churchmann.org').replace(/\/$/, ''),
  supabaseUrl: clean(process.env.SUPABASE_URL).replace(/\/$/, ''),
  anonKey: clean(process.env.SUPABASE_ANON_KEY),
  allowWrites: process.env.E2E_ALLOW_WRITES === '1',
  prefix: clean(process.env.E2E_TEST_PREFIX || '__e2e__'),
  staffRole: clean(process.env.STAFF_ROLE || 'staff'),
  // optional fixtures for token-based public pages
  tokens: {
    registration: clean(process.env.E2E_REGISTRATION_TOKEN),
    studentRegistration: clean(process.env.E2E_STUDENT_REGISTRATION_TOKEN),
    attendanceLink: clean(process.env.E2E_ATTENDANCE_LINK_TOKEN),
    prayerCode: clean(process.env.E2E_PRAYER_CODE),
    cardCode: clean(process.env.E2E_CARD_CODE),
    churchSlug: clean(process.env.E2E_CHURCH_SLUG),
  },
};

const pair = (e: string, p: string) =>
  clean(process.env[e]) && clean(process.env[p])
    ? { email: clean(process.env[e]), password: clean(process.env[p]) }
    : null;

export const creds: Record<RoleName, { email: string; password: string } | null> = {
  church_admin: pair('ADMIN_EMAIL', 'ADMIN_PASSWORD'),
  member: pair('MEMBER_EMAIL', 'MEMBER_PASSWORD'),
  super_admin: pair('SUPER_ADMIN_EMAIL', 'SUPER_ADMIN_PASSWORD'),
  staff: pair('STAFF_EMAIL', 'STAFF_PASSWORD'),
};

export const activeRoles = (Object.keys(creds) as RoleName[]).filter((r) => creds[r]);

export const supabaseHost = (() => {
  try { return new URL(env.supabaseUrl).host; } catch { return ''; }
})();

export const authFile = (role: RoleName | 'context') =>
  path.resolve(__dirname, '..', '.auth', `${role}.json`);

export function assertConfigured() {
  const missing: string[] = [];
  if (!env.supabaseUrl) missing.push('SUPABASE_URL');
  if (!env.anonKey) missing.push('SUPABASE_ANON_KEY');
  if (!creds.church_admin) missing.push('ADMIN_EMAIL / ADMIN_PASSWORD');
  if (missing.length) {
    throw new Error(`Missing required settings in e2e/.env: ${missing.join(', ')}  (see .env.example)`);
  }
}
