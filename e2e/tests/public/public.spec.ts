import { test, expect } from '../../lib/fixtures';
import { visit } from '../../lib/visit';
import { env } from '../../lib/env';
import { getContext } from '../../lib/session';
import { publicStatic, publicWithChurch, publicWithEvent } from '../../data/routes';

test.describe('public pages (logged out)', () => {
  for (const path of publicStatic) {
    test(path, async ({ page, netLog }) => {
      void netLog;
      const v = await visit(page, path, 'anon');
      expect.soft(v.textLength, 'page looks blank').toBeGreaterThan(20);
      expect.soft(v.badResponses, 'failing backend calls').toEqual([]);
      expect.soft(v.consoleErrors, 'JavaScript errors').toEqual([]);
    });
  }

  for (const tpl of [...publicWithChurch, ...publicWithEvent]) {
    test(tpl, async ({ page, netLog }) => {
      void netLog;
      const ctx = getContext();
      const path = tpl.replace('{churchId}', ctx.churchId ?? '').replace('{eventId}', ctx.ids.events ?? '');
      test.skip(path.includes('{') || /\/\/|\/$/.test(path), 'NOT COVERED: no church/event id available');
      const v = await visit(page, path, 'anon');
      expect.soft(v.textLength).toBeGreaterThan(20);
      expect.soft(v.badResponses, 'failing backend calls').toEqual([]);
      expect.soft(v.consoleErrors).toEqual([]);
    });
  }

  const tokenPages: [string, string, string][] = [
    ['/public/register/', env.tokens.registration, 'E2E_REGISTRATION_TOKEN'],
    ['/public/student-register/', env.tokens.studentRegistration, 'E2E_STUDENT_REGISTRATION_TOKEN'],
    ['/public/link-checkin/', env.tokens.attendanceLink, 'E2E_ATTENDANCE_LINK_TOKEN'],
    ['/public/prayer/', env.tokens.prayerCode, 'E2E_PRAYER_CODE'],
    ['/public/card/', env.tokens.cardCode, 'E2E_CARD_CODE'],
  ];
  for (const [prefix, token, envName] of tokenPages) {
    test(`${prefix}:token`, async ({ page, netLog }) => {
      void netLog;
      test.skip(!token, `NOT COVERED: set ${envName} in .env`);
      const v = await visit(page, prefix + token, 'anon');
      expect.soft(v.textLength).toBeGreaterThan(20);
      expect.soft(v.consoleErrors).toEqual([]);
    });
  }

  test('church website /<slug> and /<slug>/sermons', async ({ page, netLog }) => {
    void netLog;
    const slug = getContext().slug;
    test.skip(!slug, 'NOT COVERED: set E2E_CHURCH_SLUG (or give your test church a slug)');
    for (const p of [`/${slug}`, `/${slug}/sermons`]) {
      const v = await visit(page, p, 'anon');
      expect.soft(v.textLength, p).toBeGreaterThan(20);
      expect.soft(v.consoleErrors, p).toEqual([]);
    }
  });
});

test.describe('logged-out visitors are kept out of the app', () => {
  for (const path of ['/main/dashboard', '/main/members', '/main/finance', '/main/settings', '/main/admin/dashboard']) {
    test(`${path} → sign-in`, async ({ page, netLog }) => {
      void netLog;
      const v = await visit(page, path, 'anon');
      expect(v.finalPath, `ACCESS: anonymous visitor reached ${path}`).toMatch(/^\/auth\/signin/);
    });
  }
});

test.describe('SEO basics (worldwide)', () => {
  for (const path of ['/', '/auth/signin', '/auth/signup']) {
    test(`meta tags on ${path}`, async ({ page, netLog }) => {
      void netLog;
      await page.goto(env.baseUrl + path, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle').catch(() => {});
      const title = await page.title();
      const desc = await page.locator('meta[name="description"]').getAttribute('content');
      expect(title.length, 'missing <title>').toBeGreaterThan(10);
      expect(title.length, 'title too long for search results').toBeLessThanOrEqual(70);
      expect((desc ?? '').length, 'missing meta description').toBeGreaterThan(50);
      expect((desc ?? '').length, 'meta description too long').toBeLessThanOrEqual(175);
      const all = `${title} ${desc} ${await page.locator('meta[property^="og:"],meta[name^="twitter:"]').evaluateAll((els) => els.map((e) => e.getAttribute('content')).join(' '))}`;
      expect(all, 'page still mentions Ghana/Africa — should be worldwide').not.toMatch(/ghana|africa/i);
      await expect(page.locator('meta[property="og:title"]')).toHaveCount(1);
      await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
    });
  }

  test('robots.txt and sitemap.xml are served', async ({ request }) => {
    const robots = await request.get(env.baseUrl + '/robots.txt');
    expect(robots.status(), 'robots.txt missing').toBe(200);
    expect(await robots.text()).not.toMatch(/<html/i);
    const sitemap = await request.get(env.baseUrl + '/sitemap.xml');
    expect(sitemap.status(), 'sitemap.xml missing').toBe(200);
    expect(await sitemap.text()).toMatch(/<urlset|<sitemapindex/);
  });
});
