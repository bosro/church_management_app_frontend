import { test as setup, expect } from '@playwright/test';
import fs from 'node:fs';
import { activeRoles, assertConfigured, authFile, creds, env, RoleName } from '../lib/env';
import { getSession } from '../lib/session';
import { sb } from '../lib/api';
import { idSourceTables } from '../data/routes';
import { installSafety } from '../lib/safety';

setup.describe.configure({ mode: 'serial' });

setup('configuration is complete', () => assertConfigured());

for (const role of activeRoles as RoleName[]) {
  setup(`login as ${role} through the sign-in form`, async ({ page, context }) => {
    await installSafety(context, `login-${role}`);
    const c = creds[role]!;
    await page.goto(env.baseUrl + '/auth/signin');
    await page.locator('#email').fill(c.email);
    await page.locator('#password').fill(c.password);
    await page.locator('button[type=submit]').click();

    const outcome = await Promise.race([
      page.waitForURL(/\/main\//, { timeout: 30_000 }).then(() => 'ok'),
      page.waitForURL(/two-factor/, { timeout: 30_000 }).then(() => '2fa'),
      page.locator('.error-alert').waitFor({ timeout: 30_000 }).then(() => 'error'),
    ]).catch(() => 'timeout');

    if (outcome === '2fa') throw new Error(`${role}: this account has two-factor enabled. Use a dedicated test account with 2FA off.`);
    if (outcome === 'error') throw new Error(`${role}: sign-in rejected: ${await page.locator('.error-alert').innerText()}`);
    expect(outcome, `${role}: did not reach /main after sign-in`).toBe('ok');

    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
    await context.storageState({ path: authFile(role) });
    expect(getSession(role), `${role}: no Supabase session found after login`).not.toBeNull();
  });
}

// Find a real church id + one real row id per table, so :param routes can be visited.
setup('discover test-church ids', async () => {
  const admin = getSession('church_admin');
  expect(admin, 'church_admin must be able to log in').not.toBeNull();
  const ctx: any = { ids: {} };

  for (const t of ['users', 'profiles']) {
    const r = await sb(`/rest/v1/${t}?select=church_id&id=eq.${admin!.userId}&limit=1`, { token: admin!.token, role: 'church_admin' });
    if (r.status === 200 && r.json?.[0]?.church_id) { ctx.churchId = r.json[0].church_id; break; }
  }
  expect(ctx.churchId, 'could not find the church_id of the admin account (users/profiles table)').toBeTruthy();

  const slug = await sb(`/rest/v1/churches?select=slug&id=eq.${ctx.churchId}&limit=1`, { token: admin!.token, role: 'church_admin' });
  if (slug.status === 200 && slug.json?.[0]?.slug) ctx.slug = slug.json[0].slug;
  if (env.tokens.churchSlug) ctx.slug = env.tokens.churchSlug;

  for (const table of idSourceTables) {
    const filter = table === 'users' ? '' : `&church_id=eq.${ctx.churchId}`;
    let r = await sb(`/rest/v1/${table}?select=id&limit=1${filter}`, { token: admin!.token, role: 'church_admin' });
    if (r.status === 400 && filter) r = await sb(`/rest/v1/${table}?select=id&limit=1`, { token: admin!.token, role: 'church_admin' });
    if (r.status === 200 && r.json?.[0]?.id) ctx.ids[table] = r.json[0].id;
  }
  fs.writeFileSync(authFile('context'), JSON.stringify(ctx, null, 2));
  console.log('Discovered ids for:', Object.keys(ctx.ids).join(', ') || '(none)');
  console.log('No data found for:', idSourceTables.filter((t) => !ctx.ids[t]).join(', ') || '(all present)');
});
