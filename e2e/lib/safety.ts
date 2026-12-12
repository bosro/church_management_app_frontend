import type { BrowserContext, Route } from '@playwright/test';
import { env, supabaseHost } from './env';
import { classify } from './classify';
import { recordUrl } from './recorder';

/**
 * SAFETY NET — installed on every browser context.
 *
 * The app is LIVE, so the browser tests are read-only by default:
 *   - Paystack (scripts, checkout, API, edge functions)      -> ALWAYS blocked
 *   - SMS / email senders, invites, user deletion            -> ALWAYS blocked
 *   - Any database / storage / auth write                    -> blocked unless E2E_ALLOW_WRITES=1
 * Blocked calls get a harmless fake 200 so the page keeps running, and they are
 * listed in the coverage report as "blocked (not exercised)".
 */

// Edge functions that cost money, message real people or destroy accounts.
const ALWAYS_BLOCKED_FUNCTIONS = /^(paystack-|send-communication|send-event-registration-sms|test-sms-provider|invite-user|delete-auth-user|notify-)/;
// Edge functions that only read.
const READ_ONLY_FUNCTIONS = /^(sms-balance|sender-id-check)$/;

// RPCs that only read. Everything else (create_/update_/record_/...) is a write.
const READ_RPC = new RegExp(
  '^(' + [
    'get_', 'is_', 'check_quota', 'effective_plan_id', 'my_church_is_active', 'search_',
    'public_get', 'public_search', 'validate_', 'sermon_files_list', 'two_factor_status',
    'feeding_access_mode', 'feeding_admin_get', 'feeding_admin_overview',
    'treasurer_access_info', 'treasurer_get_settings', 'treasurer_admin_entries',
    'support_my_tickets', 'support_get_ticket',
    'admin_list', 'admin_get', 'admin_audit', 'admin_recent', 'admin_webhook_problems',
    'admin_sms_overview', 'admin_sms_church_detail',
  ].join('|') + ')',
);
const PAYSTACK_RPC = /paystack/i;

const PAYSTACK_URL = /paystack\.(co|com)|js\.paystack|checkout\.paystack/i;

export const blocked = { count: 0 };

const fake = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

export async function installSafety(context: BrowserContext, role: string) {
  // 1) third-party Paystack hosts: never reachable
  await context.route(PAYSTACK_URL, async (route) => {
    blocked.count++;
    recordUrl('ui', role, route.request().method(), route.request().url(), 'blocked', undefined, 'paystack');
    await route.abort();
  });

  if (!supabaseHost) return;

  // 2) Supabase traffic
  await context.route((u) => u.host === supabaseHost, async (route) => {
    const req = route.request();
    const method = req.method();
    const url = req.url();
    const { kind, name } = classify(url);
    const isRead = method === 'GET' || method === 'HEAD' || method === 'OPTIONS';
    const block = (reason: string, body: unknown = null) => {
      blocked.count++;
      recordUrl('ui', role, method, url, 'blocked', undefined, reason);
      return fake(route, body);
    };

    if (kind === 'function') {
      if (ALWAYS_BLOCKED_FUNCTIONS.test(name)) return block('money-or-messaging-function');
      if (!READ_ONLY_FUNCTIONS.test(name) && !isRead && !env.allowWrites) return block('write-function', {});
      return route.continue();
    }
    if (kind === 'rpc') {
      if (PAYSTACK_RPC.test(name)) return block('paystack-rpc', {});
      if (!READ_RPC.test(name) && !env.allowWrites) return block('write-rpc', null);
      return route.continue();
    }
    if (kind === 'table') {
      if (!isRead && !env.allowWrites) return block('table-write', []);
      return route.continue();
    }
    if (kind === 'storage') {
      if (!isRead && !/\/object\/list\//.test(url) && !env.allowWrites) return block('storage-write', {});
      return route.continue();
    }
    if (kind === 'auth') {
      // allow token refresh + reading the current user; block anything that changes the account/session
      const okAuth = (name === 'token' && method === 'POST') || (name === 'user' && isRead) || name === 'settings';
      if (!okAuth) return block('auth-change', {});
      return route.continue();
    }
    return route.continue();
  });
}
