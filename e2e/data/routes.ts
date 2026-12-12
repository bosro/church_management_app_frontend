/**
 * Every route in the app, taken from the Angular routing modules.
 * `:param` routes are resolved at run time from real rows in your test church
 * (see `idSources`). If the church has no row, the route is reported as
 * "not covered" instead of silently passing.
 */

export const staticRoutes: string[] = [
  // dashboard & misc
  '/main/dashboard', '/main/tutorials', '/main/support', '/main/prayer', '/main/website-sermons', '/main/settings',
  // members
  '/main/members', '/main/members/add', '/main/members/import', '/main/members/registration-links',
  // attendance
  '/main/attendance', '/main/attendance/create', '/main/attendance/reports', '/main/attendance/check-in', '/main/attendance/visitors',
  // finance (Paystack calls are blocked by the safety net)
  '/main/finance', '/main/finance/giving', '/main/finance/service-entry', '/main/finance/treasurer-access',
  '/main/finance/record-giving', '/main/finance/pledges', '/main/finance/pledges/create', '/main/finance/withdrawals',
  '/main/finance/payment-links', '/main/finance/reports', '/main/finance/categories', '/main/finance/expenses', '/main/finance/welfare',
  // forms, ministries, branches, cells, events
  '/main/forms', '/main/forms/create',
  '/main/ministries', '/main/ministries/create', '/main/ministries/add',
  '/main/branches', '/main/branches/create', '/main/branches/compare', '/main/branches/remittance', '/main/branches/transfers', '/main/branches/reports',
  '/main/cells',
  '/main/events', '/main/events/create',
  // communications
  '/main/communications', '/main/communications/create', '/main/communications/sender-id', '/main/communications/sms-logs', '/main/communications/email-logs',
  // user roles
  '/main/user-roles', '/main/user-roles/create', '/main/user-roles/templates',
  // cms & sermons
  '/main/cms', '/main/cms/pages', '/main/cms/pages/create', '/main/cms/blog', '/main/cms/blog/create',
  '/main/sermons', '/main/sermons/create', '/main/sermons/series',
  // member area
  '/main/my-giving', '/main/my-giving/make-payment', '/main/my-giving/history',
  // plan-gated modules
  '/main/voting', '/main/voting/manage',
  '/main/job-hub', '/main/job-hub/manage',
  '/main/building-campaign', '/main/building-campaign/new',
  // school / reports module
  '/main/reports', '/main/reports/students', '/main/reports/students/add', '/main/reports/students/import',
  '/main/reports/students/registration-links', '/main/reports/classes',
  '/main/reports/fees/structures', '/main/reports/fees/students', '/main/reports/fees/school-expenses', '/main/reports/fees/report',
  '/main/reports/fees/receipts', '/main/reports/fees/feeding-admin', '/main/reports/fees/feeding-settings', '/main/reports/fees/feeding-expenses',
  '/main/reports/exams', '/main/reports/exams/create', '/main/reports/settings/grading', '/main/reports/settings/subjects',
];

export const superAdminRoutes: string[] = [
  '/main/admin/dashboard', '/main/admin/signup-requests', '/main/admin/users', '/main/admin/churches', '/main/admin/plans',
  '/main/admin/finance', '/main/admin/visitors', '/main/admin/support', '/main/admin/tutorials', '/main/admin/sms-settings',
  '/main/admin/sender-id-requests', '/main/admin/sms-credits', '/main/admin/audit-log', '/main/admin/payment-reconciliation',
];

/** :param routes -> which table supplies a real id. `key` = name stored in e2e context. */
export interface DynamicRoute { path: string; params: Record<string, string> }
export const dynamicRoutes: DynamicRoute[] = [
  { path: '/main/members/:id', params: { id: 'members' } },
  { path: '/main/members/:id/edit', params: { id: 'members' } },
  { path: '/main/attendance/:id', params: { id: 'attendance_events' } },
  { path: '/main/attendance/:id/mark', params: { id: 'attendance_events' } },
  { path: '/main/branches/:id', params: { id: 'branches' } },
  { path: '/main/branches/:id/edit', params: { id: 'branches' } },
  { path: '/main/cms/pages/:id/edit', params: { id: 'cms_pages' } },
  { path: '/main/cms/blog/:id/edit', params: { id: 'blog_posts' } },
  { path: '/main/events/:id', params: { id: 'events' } },
  { path: '/main/events/:id/edit', params: { id: 'events' } },
  { path: '/main/events/:id/check-in', params: { id: 'events' } },
  { path: '/main/finance/pledges/:id', params: { id: 'pledges' } },
  { path: '/main/finance/welfare/:memberId', params: { memberId: 'members' } },
  { path: '/main/forms/:id/edit', params: { id: 'custom_forms' } },
  { path: '/main/forms/:id/fill', params: { id: 'custom_forms' } },
  { path: '/main/forms/:id/submissions', params: { id: 'custom_forms' } },
  { path: '/main/job-hub/manage/:id', params: { id: 'job_posts' } },
  { path: '/main/job-hub/:id', params: { id: 'job_posts' } },
  { path: '/main/ministries/:id', params: { id: 'ministries' } },
  { path: '/main/ministries/:id/edit', params: { id: 'ministries' } },
  { path: '/main/reports/students/:id', params: { id: 'students' } },
  { path: '/main/reports/students/:id/edit', params: { id: 'students' } },
  { path: '/main/reports/fees/record/:studentId', params: { studentId: 'students' } },
  { path: '/main/reports/exams/:id/results', params: { id: 'exams' } },
  { path: '/main/reports/exams/:examId/students/:studentId/report', params: { examId: 'exams', studentId: 'students' } },
  { path: '/main/sermons/:id', params: { id: 'sermons' } },
  { path: '/main/sermons/:id/edit', params: { id: 'sermons' } },
  { path: '/main/user-roles/manage-permission/:id/permissions', params: { id: 'users' } },
  { path: '/main/voting/manage/:id', params: { id: 'voting_categories' } },
  { path: '/main/voting/:id', params: { id: 'voting_categories' } },
];

/** Tables we pull one real id from (church-scoped) to resolve dynamic routes. */
export const idSourceTables = Array.from(new Set(dynamicRoutes.flatMap((r) => Object.values(r.params))));

/** Public pages that need no login. `{churchId}` / `{eventId}` are filled from your test church. */
export const publicStatic: string[] = [
  '/auth/signin', '/auth/signup', '/auth/forgot-password', '/auth/reset-password', '/auth/accept-invite', '/auth/email-confirmed',
  '/website-builder', '/unauthorized', '/account-paused',
];
export const publicWithChurch: string[] = [
  '/public/give/{churchId}', '/public/treasurer/{churchId}', '/public/feeding-fees/{churchId}', '/public/building-campaign/{churchId}',
];
export const publicWithEvent: string[] = ['/public/event-register/{eventId}'];

/** Access policy invariants (taken from the route guards). Anything not listed may load OR redirect to /unauthorized. */
export const MUST_BE_DENIED: Record<string, string[]> = {
  member: ['/main/admin', '/main/finance', '/main/user-roles', '/main/branches', '/main/communications', '/main/sermons', '/main/website-sermons', '/main/building-campaign', '/main/reports'],
  church_admin: ['/main/admin'],
  staff: ['/main/admin', '/main/user-roles', '/main/branches'],
};
/** Routes that church_admin may legitimately be bounced from because the *plan* lacks the feature. */
export const PLAN_GATED = ['/main/voting', '/main/job-hub', '/main/building-campaign', '/main/reports', '/main/communications/sender-id'];
