import type { Page } from '@playwright/test';
import { blocked } from './safety';
import { recordRoute } from './recorder';
import { env, supabaseHost } from './env';

// Console noise that is not an app bug.
const IGNORED_CONSOLE = [
  /favicon/i, /ResizeObserver/i, /Download the Angular DevTools/i, /\[vite\]/i,
  /Failed to load resource.*(paystack|google|gstatic|fonts|youtube|img\.youtube)/i,
  /net::ERR_FAILED.*paystack/i, /ERR_BLOCKED_BY_CLIENT/i, /Google Maps|googletagmanager|analytics/i,
];

export interface VisitResult {
  outcome: 'loaded' | 'denied' | 'logged-out';
  finalPath: string;
  consoleErrors: string[];
  badResponses: string[];   // supabase calls that failed in a way that signals a real problem
  warnings: string[];
  blockedDuringVisit: number;
  textLength: number;
}

export async function visit(page: Page, path: string, role: string): Promise<VisitResult> {
  const consoleErrors: string[] = [];
  const badResponses: string[] = [];
  const warnings: string[] = [];

  const onConsole = (m: any) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    if (IGNORED_CONSOLE.some((r) => r.test(t))) return;
    consoleErrors.push(t.slice(0, 300));
  };
  const onPageError = (e: Error) => consoleErrors.push(`PAGE ERROR: ${e.message.slice(0, 300)}`);
  const onResponse = (r: any) => {
    let u: URL;
    try { u = new URL(r.url()); } catch { return; }
    if (u.host !== supabaseHost) return;
    const s = r.status();
    if (s < 400) return;
    const label = `${r.request().method()} ${u.pathname}${u.search.slice(0, 60)} -> ${s}`;
    // 406 is PostgREST's answer to .single() with 0 rows: normal for empty test data.
    if (s === 406) { warnings.push(label + ' (empty .single())'); return; }
    // a 400 on a refresh-token call at the very start is session noise
    badResponses.push(label);
  };

  page.on('console', onConsole);
  page.on('pageerror', onPageError);
  page.on('response', onResponse);
  blocked.count = 0;

  try {
    await page.goto(env.baseUrl + path, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => { /* long-polling pages */ });
    await page.waitForTimeout(600);
  } finally {
    page.off('console', onConsole);
    page.off('pageerror', onPageError);
    page.off('response', onResponse);
  }

  const finalPath = new URL(page.url()).pathname;
  const outcome: VisitResult['outcome'] =
    finalPath.startsWith('/unauthorized') || finalPath.startsWith('/account-paused') ? 'denied'
    : finalPath.startsWith('/auth/signin') && !path.startsWith('/auth') ? 'logged-out'
    : 'loaded';

  const textLength = await page.evaluate(() => (document.body?.innerText ?? '').trim().length).catch(() => 0);
  recordRoute({ role, path, outcome });
  return { outcome, finalPath, consoleErrors, badResponses, warnings, blockedDuringVisit: blocked.count, textLength };
}
