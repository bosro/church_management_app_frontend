import { test, expect } from '../../lib/fixtures';
import { visit } from '../../lib/visit';
import { staticRoutes, superAdminRoutes, dynamicRoutes, MUST_BE_DENIED, PLAN_GATED } from '../../data/routes';
import { getContext } from '../../lib/session';
import { recordRoute } from '../../lib/recorder';

/**
 * Opens every route as the logged-in role (read-only, see lib/safety.ts) and checks:
 *   - the page renders (not blank), no uncaught JS errors, no failing database calls
 *   - access rules: routes that role must NOT reach really bounce to /unauthorized
 */
const startsWithAny = (p: string, prefixes: string[]) => prefixes.some((x) => p === x || p.startsWith(x + '/'));

async function checkRoute(page: any, role: string, path: string, label = path) {
  const v = await visit(page, path, role);
  const mustDeny = startsWithAny(path, MUST_BE_DENIED[role] ?? []);

  if (mustDeny) {
    expect(v.outcome, `ACCESS: ${role} should NOT be able to open ${path} but ended on ${v.finalPath}`).toBe('denied');
    return v;
  }
  if (v.outcome === 'logged-out') throw new Error(`${path}: session lost, bounced to sign-in`);
  if (v.outcome === 'denied') {
    const planGated = startsWithAny(path, PLAN_GATED);
    test.info().annotations.push({ type: 'denied', description: `${role} → ${path} redirected to ${v.finalPath}${planGated ? ' (plan-gated feature)' : ''}` });
    if (role === 'church_admin' && !planGated) {
      expect.soft(v.outcome, `church_admin was refused ${path} (not a plan-gated feature)`).toBe('loaded');
    }
    return v;
  }

  expect.soft(v.textLength, `${label}: page looks blank`).toBeGreaterThan(30);
  expect.soft(v.badResponses, `${label}: failing backend calls`).toEqual([]);
  if (v.blockedDuringVisit > 0) {
    // blocked Paystack/write calls can legitimately trigger console errors; report, don't fail
    if (v.consoleErrors.length) test.info().annotations.push({ type: 'console (after blocked calls)', description: v.consoleErrors.join(' | ') });
  } else {
    expect.soft(v.consoleErrors, `${label}: JavaScript errors in console`).toEqual([]);
  }
  for (const w of v.warnings) test.info().annotations.push({ type: 'warning', description: w });
  return v;
}

test.describe('static routes', () => {
  for (const path of staticRoutes) {
    test(path, async ({ page, netLog, role }) => { void netLog; await checkRoute(page, role, path); });
  }
});

test.describe('super-admin area', () => {
  for (const path of superAdminRoutes) {
    test(path, async ({ page, netLog, role }) => {
      void netLog;
      if (role === 'super_admin') await checkRoute(page, role, path);
      else {
        const v = await visit(page, path, role);
        expect(v.outcome, `ACCESS: ${role} must not open ${path} (landed on ${v.finalPath})`).toBe('denied');
      }
    });
  }
});

test.describe('pages with :params (real ids from your test church)', () => {
  for (const r of dynamicRoutes) {
    test(r.path, async ({ page, netLog, role }) => {
      void netLog;
      const ctx = getContext();
      let path = r.path;
      for (const [param, table] of Object.entries(r.params)) {
        const id = ctx.ids[table];
        if (!id) {
          recordRoute({ role, path: r.path, outcome: 'skipped', note: `no rows in ${table}` });
          test.skip(true, `NOT COVERED: the test church has no row in "${table}"`);
        }
        path = path.replace(`:${param}`, id);
      }
      await checkRoute(page, role, path, r.path);
    });
  }
});
