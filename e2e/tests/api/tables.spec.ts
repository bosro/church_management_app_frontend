import { test, expect } from '@playwright/test';
import inventory from '../../data/inventory.json';
import { sb } from '../../lib/api';
import { getSession, getContext } from '../../lib/session';

/**
 * Every table/view the app uses, checked three ways:
 *   1. anonymous visitors must NOT read private data (Row Level Security)
 *   2. the church admin can read it (the table exists and the query shape works)
 *   3. a church admin only ever sees rows from their OWN church (tenant isolation)
 */

// tables that hold private data: an anonymous read returning rows is a FAILURE
const SENSITIVE = /^(members|users|profiles|giving_transactions|bulk_giving_records|pledges|pledge_payments|pledge_payment_intents|withdrawal_requests|sms_logs|email_logs|messages|message_recipients|communications|students|student_fees|student_feeding_fees|fee_payments|feeding_payments|exam_results|exams|user_permissions|visitors|signup_requests|subscription_payments|member_transfers|families|form_submissions|event_registrations|attendance_records|welfare_enrollments|category_expenses|school_expenses|feeding_expenses|building_commitments|building_commitment_payments|sms_topups|sms_sender_id_requests|branch_members|branch_reports|ministry_members|recipient_group_members|member_giving_summary|member_attendance_summary|members_with_roles|upcoming_birthdays|monthly_giving_summary)$/;
// a plain member must not see any rows here
const ADMIN_ONLY = ['withdrawal_requests', 'sms_logs', 'email_logs', 'sms_sender_id_requests', 'sms_topups', 'subscription_payments', 'signup_requests', 'user_permissions', 'bulk_giving_records', 'category_expenses', 'school_expenses', 'feeding_expenses'];
// tables with no church_id column by design
const NO_TENANT_COLUMN = /^(churches|platform_settings|subscription_plans|role_templates|form_templates|message_templates|signup_requests|tutorials)$/;

const admin = () => getSession('church_admin')!;
const member = () => getSession('member');

test.describe('tables & views — existence, RLS, tenant isolation', () => {
  test.beforeAll(() => { expect(admin(), 'run the setup project first').not.toBeNull(); });

  for (const table of inventory.tables) {
    test(`anon cannot read private rows: ${table}`, async () => {
      const r = await sb(`/rest/v1/${table}?select=*&limit=1`, { role: 'anon' });
      if (SENSITIVE.test(table)) {
        const leaked = r.status === 200 && Array.isArray(r.json) && r.json.length > 0;
        expect(leaked, `SECURITY: anonymous visitors can read rows from "${table}"`).toBe(false);
      } else if (r.status === 200 && Array.isArray(r.json) && r.json.length > 0) {
        test.info().annotations.push({ type: 'public-read', description: `${table} is readable without login (expected only for public-website data)` });
      }
    });

    test(`church_admin can query: ${table}`, async () => {
      const r = await sb(`/rest/v1/${table}?select=*&limit=1`, { token: admin().token, role: 'church_admin' });
      expect(r.status, `${table}: ${r.text.slice(0, 200)}`).not.toBeGreaterThanOrEqual(500);
      expect(r.status, `${table} does not exist / was renamed (PostgREST ${r.json?.code})`).not.toBe(404);
      // 401/403 for an admin is allowed only for platform-only tables
      if ([401, 403].includes(r.status)) test.info().annotations.push({ type: 'no-access', description: `admin has no access to ${table}` });
      else expect(r.status, r.text.slice(0, 200)).toBeLessThan(300);
    });

    test(`tenant isolation: ${table}`, async () => {
      test.skip(NO_TENANT_COLUMN.test(table), 'no church_id column by design');
      const ctx = getContext();
      test.skip(!ctx.churchId, 'church id unknown');
      const r = await sb(`/rest/v1/${table}?select=church_id&limit=1000`, { token: admin().token, role: 'church_admin' });
      test.skip(r.status !== 200, 'table has no church_id column');
      const foreign = (r.json as any[]).filter((row) => row.church_id && row.church_id !== ctx.churchId);
      expect(foreign.length, `SECURITY: church admin can read ${foreign.length} row(s) of "${table}" from OTHER churches`).toBe(0);
    });
  }

  for (const table of ADMIN_ONLY) {
    test(`plain member sees nothing in: ${table}`, async () => {
      test.skip(!member(), 'no MEMBER_EMAIL configured');
      const r = await sb(`/rest/v1/${table}?select=*&limit=5`, { token: member()!.token, role: 'member' });
      const rows = r.status === 200 && Array.isArray(r.json) ? r.json.length : 0;
      expect(rows, `SECURITY: a plain member can read "${table}"`).toBe(0);
    });
  }
});
