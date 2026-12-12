import { test as base, expect } from '@playwright/test';
import { installSafety } from './safety';
import { recordUrl } from './recorder';
import { supabaseHost } from './env';

type Fx = { role: string; netLog: { status: number; method: string; url: string }[]; blockedCount: () => number };

/** `test` with the safety net + network recording applied to every page. */
export const test = base.extend<Fx>({
  role: [async ({}, use, testInfo) => use((testInfo.project.metadata as any)?.role ?? 'anon'), { auto: false }],
  context: async ({ context }, use, testInfo) => {
    const role = (testInfo.project.metadata as any)?.role ?? 'anon';
    await installSafety(context, role);
    await use(context);
  },
  netLog: async ({ page, role }, use, testInfo) => {
    const log: { status: number; method: string; url: string }[] = [];
    page.on('response', (r) => {
      let host = '';
      try { host = new URL(r.url()).host; } catch { /* ignore */ }
      if (host !== supabaseHost) return;
      const req = r.request();
      log.push({ status: r.status(), method: req.method(), url: r.url() });
      recordUrl('ui', role, req.method(), r.url(), r.status(), testInfo.title);
    });
    await use(log);
  },
});
export { expect };
