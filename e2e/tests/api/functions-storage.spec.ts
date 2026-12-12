import { test, expect } from '@playwright/test';
import inventory from '../../data/inventory.json';
import { env } from '../../lib/env';
import { sb } from '../../lib/api';
import { recordUrl } from '../../lib/recorder';
import { getSession } from '../../lib/session';

const admin = () => getSession('church_admin')!;

test.describe('edge functions are deployed (Paystack functions deliberately skipped)', () => {
  for (const fn of inventory.functions.filter((f) => !/paystack/i.test(f))) {
    test(`functions/${fn}`, async () => {
      // OPTIONS (CORS pre-flight) never runs the function body: no SMS, no emails, no writes.
      const url = `${env.supabaseUrl}/functions/v1/${fn}`;
      const res = await fetch(url, {
        method: 'OPTIONS',
        headers: { Origin: env.baseUrl, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type,apikey' },
      });
      recordUrl('api-probe', 'anon', 'OPTIONS', url, res.status);
      expect(res.status, `edge function "${fn}" is not deployed (404)`).not.toBe(404);
      expect(res.status, `edge function "${fn}" crashes on startup (${res.status})`).toBeLessThan(500);
      const allow = res.headers.get('access-control-allow-origin');
      if (!allow) test.info().annotations.push({ type: 'cors', description: `${fn}: no Access-Control-Allow-Origin header` });
    });
  }
});

test.describe('storage buckets', () => {
  for (const bucket of inventory.buckets) {
    test(`bucket exists: ${bucket}`, async () => {
      const r = await sb(`/storage/v1/bucket/${bucket}`, { token: admin().token, role: 'church_admin', source: 'api-probe' });
      expect(r.status, `bucket "${bucket}" missing or admin cannot see it: ${r.text.slice(0, 150)}`).toBe(200);
      test.info().annotations.push({ type: 'visibility', description: `${bucket}: ${r.json?.public ? 'PUBLIC' : 'private'}` });
    });

    test(`anonymous cannot list files: ${bucket}`, async () => {
      const r = await sb(`/storage/v1/object/list/${bucket}`, { method: 'POST', body: { prefix: '', limit: 5 }, role: 'anon' });
      const sensitive = /receipt|expense|photo|member/i.test(bucket);
      const listed = r.status === 200 && Array.isArray(r.json) && r.json.length > 0;
      if (sensitive) expect(listed, `SECURITY: anonymous visitors can list files in "${bucket}"`).toBe(false);
      else if (listed) test.info().annotations.push({ type: 'public-files', description: `${bucket} lists files anonymously` });
    });
  }
});
