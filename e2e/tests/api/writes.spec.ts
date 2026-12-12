import { test, expect } from '@playwright/test';
import { env } from '../../lib/env';
import { sb } from '../../lib/api';
import { getSession, getContext } from '../../lib/session';

/**
 * OPT-IN write lifecycle. Skipped unless E2E_ALLOW_WRITES=1.
 * Creates ONE row named "<prefix>...", edits it, reads it back, deletes it.
 * Run it only against a dedicated TEST church.
 */
test.describe('write lifecycle (create → read → update → delete)', () => {
  test.skip(!env.allowWrites, 'set E2E_ALLOW_WRITES=1 to run the write tests');
  test.describe.configure({ mode: 'serial' });

  const admin = () => getSession('church_admin')!;
  let id: string | undefined;
  const name = `${env.prefix}category-${Date.now()}`;

  test.afterAll(async () => {
    if (id) await sb(`/rest/v1/giving_categories?id=eq.${id}`, { method: 'DELETE', token: admin().token, role: 'church_admin' });
  });

  test('admin can create a giving category', async () => {
    const ctx = getContext();
    const r = await sb('/rest/v1/giving_categories', {
      method: 'POST', token: admin().token, role: 'church_admin', headers: { Prefer: 'return=representation' },
      body: { church_id: ctx.churchId, name, description: 'created by e2e', is_active: true },
    });
    expect(r.status, r.text).toBe(201);
    id = r.json[0].id;
  });

  test('admin can read and update it', async () => {
    test.skip(!id);
    const upd = await sb(`/rest/v1/giving_categories?id=eq.${id}`, {
      method: 'PATCH', token: admin().token, role: 'church_admin', headers: { Prefer: 'return=representation' },
      body: { description: 'updated by e2e' },
    });
    expect(upd.status, upd.text).toBe(200);
    expect(upd.json[0].description).toBe('updated by e2e');
  });

  test('a plain member can NOT write to it', async () => {
    const m = getSession('member');
    test.skip(!id || !m, 'needs a MEMBER account');
    const r = await sb(`/rest/v1/giving_categories?id=eq.${id}`, {
      method: 'PATCH', token: m!.token, role: 'member', headers: { Prefer: 'return=representation' }, body: { description: 'hacked' },
    });
    const changed = r.status === 200 && Array.isArray(r.json) && r.json.length > 0;
    expect(changed, 'SECURITY: a member modified a giving category').toBe(false);
  });

  test('admin can delete it', async () => {
    test.skip(!id);
    const r = await sb(`/rest/v1/giving_categories?id=eq.${id}`, { method: 'DELETE', token: admin().token, role: 'church_admin', headers: { Prefer: 'return=representation' } });
    expect(r.status, r.text).toBe(200);
    id = undefined;
  });
});
