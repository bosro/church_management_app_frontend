# Churchmann end-to-end test suite

Playwright suite that checks the **live app** end to end: every page, every backend
table / database function / edge function / storage bucket the code uses, and the
security rules between churches and roles. **Paystack is never touched.**

It is **read-only by default**. Nothing is created, changed, deleted or sent unless you opt in.

## 1. One-time setup

1. Put this `e2e` folder in the root of your project (next to `src/`).
2. In your app create a **dedicated test church** with:
   - a `church_admin` account (this is `ADMIN_*`, required)
   - a plain `member` account (`MEMBER_*`, recommended)
   - optional: a limited staff account such as `finance_officer` (`STAFF_*`) and a platform `super_admin` (`SUPER_ADMIN_*`)
   - **two-factor OFF** on all of them, and a little sample data (a member, event, pledge, ministry, form, student ...). Routes that need a row the church doesn't have are reported as "NOT COVERED".
3. ```
   cd e2e
   cp .env.example .env        # then fill in the accounts
   npm run setup               # installs deps + Chrome for Playwright
   ```

## 2. Run

| Command | What it does |
|---|---|
| `npm test` | Everything, read-only |
| `npm run test:api` | Backend only: tables, RLS, tenant isolation, RPCs, edge functions, buckets |
| `npm run test:ui` | Browser only: public pages, SEO, and every route as each role |
| `npm run test:security` | Just the "can the wrong person see this?" checks |
| `npm run test:writes` | Opt-in create → edit → delete lifecycle (test church only) |
| `npm run report` | Opens the HTML report |
| `npm run inventory` | Re-scans `src/` after you add features, so new tables/RPCs get tested |

## 3. Reading the results

* **`reports/coverage.md`** — the "stones left unturned" report. For every table, RPC, edge function and bucket the code references it says: *exercised* (the real app called it), *probed only* (exists, but no page called it), *blocked* (safety net stopped it) or **NOT TOUCHED**. It also lists backend calls that failed while browsing, and a route × role access matrix.
* **`reports/html`** — standard Playwright report with screenshots/traces for failures.
* Failures starting with **`SECURITY:`** are the ones to fix first (data visible to the wrong visitor/church/member). **`ACCESS:`** means a role reached a page it should not.

## 4. What is covered

| Area | Checks |
|---|---|
| Sign-in | real login form for each role (also catches 2FA / bad credentials) |
| Tables & views (86) | exist; admin can query; anonymous cannot read private rows; an admin sees only their own church's rows; members can't read admin-only tables |
| Database functions (146) | each still exists in the database (checked **without running it**) |
| Edge functions (21 non-Paystack) | deployed and not crashing (CORS pre-flight only — never runs them) |
| Storage buckets (5) | exist; private ones can't be listed anonymously |
| Pages | all ~85 static routes + ~30 `:id` pages for each role: renders, no JS errors, no failing backend calls |
| Access rules | member/staff/admin can't open pages they shouldn't; logged-out visitors are sent to sign-in |
| Public pages | giving, treasurer, feeding fees, event registration, auth pages, church website (with optional tokens) |
| SEO | title/description length, Open Graph, no leftover "Ghana/Africa", `robots.txt`, `sitemap.xml` |

## 5. Safety guarantees (the app is live)

* **Always blocked, even with writes enabled:** every Paystack script/API/edge function/RPC, SMS and email senders (`send-communication`, `send-event-registration-sms`, `test-sms-provider`, `notify-*`), `invite-user`, `delete-auth-user`.
* **Blocked unless `E2E_ALLOW_WRITES=1`:** every database insert/update/delete, every non-read RPC, storage uploads, and account changes (password/sign-out).
* Blocked calls get a harmless fake response so pages keep rendering, and they show up as "blocked" in the coverage report.
* The suite only navigates; it never clicks Save/Delete/Pay buttons. The write lifecycle test touches one `giving_categories` row named `__e2e__category-…` and removes it.
* RPC checks use HTTP `GET`, which PostgREST runs in a read-only transaction, so even a mis-classified function cannot write.

## 6. Not covered (by design or yet)

* Paystack flows and real SMS/email delivery.
* Button-level flows (filling and submitting each form). Add them in `tests/ui/` using the same `test` from `lib/fixtures.ts`, so the safety net stays on.
* Pages behind tokens you haven't provided in `.env`.
* Console errors on pages that triggered a blocked call are reported as notes, not failures (a blocked Paystack balance call can legitimately upset a widget).
