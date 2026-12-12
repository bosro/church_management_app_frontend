import { test, expect } from '@playwright/test';
import inventory from '../../data/inventory.json';
import { sb } from '../../lib/api';
import { getSession } from '../../lib/session';

/**
 * Checks that every database function the app calls still EXISTS, without running it.
 *
 * We send a GET with a made-up argument. PostgREST then:
 *   - answers 404 (PGRST202) if no function with that name exists,
 *   - answers 405 for functions that write (it only allows POST for those),
 *   - runs read-only functions inside a READ ONLY transaction, so nothing can be written.
 * The hint in a 404 ("Perhaps you meant to call...") tells us the name exists with other arguments.
 */
test.describe('database functions (RPC) exist', () => {
  const admin = () => getSession('church_admin')!;

  for (const fn of inventory.rpcs) {
    test(`rpc/${fn}`, async () => {
      expect(admin(), 'run the setup project first').not.toBeNull();
      const r = await sb(`/rest/v1/rpc/${fn}?__e2e_probe__=1`, { token: admin().token, role: 'church_admin', source: 'api-probe' });

      if (r.status === 404 && r.json?.code === 'PGRST202') {
        const exists = /perhaps you meant|did you mean/i.test(r.json?.hint ?? '') || /\(.*\)/.test(r.json?.hint ?? '');
        expect(exists, `rpc/${fn} is MISSING in the database (the app calls it): ${r.json?.message}`).toBe(true);
        return;
      }
      expect(r.status, `rpc/${fn} returned a server error: ${r.text.slice(0, 200)}`).toBeLessThan(500);
    });
  }
});
