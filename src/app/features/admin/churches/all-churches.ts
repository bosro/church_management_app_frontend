// src/app/features/admin/churches/all-churches.ts
// STANDALONE super-admin page "All churches" (replaces the old Churches page: everything it did is here).
//  - list, newest signups first, with plan, expiry, size chosen at sign-up, members vs plan limit, status
//  - filter: All / Active / Expiring / Expired / Suspended, and search
//  - per church: Details (overview, members, branches & staff, payments), Subscription, Edit, Suspend / Reactivate
//  - Add church, Export contacts (CSV) for broadcasting
// Needs r31 admin_churches_v2.sql. Route (admin-module.ts): { path: 'churches', loadComponent: () => import('./churches/all-churches').then(m => m.AllChurchesComponent) }
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { SupabaseService } from '../../../core/services/supabase';
import { AdminService } from '../services/admin.service';
import { SubscriptionService, SubscriptionPlan } from '../../../core/services/subscription.service';
import { SmsSettingsService } from '../../../core/services/sms-settings.service';
import { CHURCH_SIZE_OPTIONS, churchSizeLabel } from '../../../core/constants/church-sizes';

interface ChurchRow {
  id: string; name: string; signup_at: string | null; admin_name: string | null; admin_email: string | null;
  admin_phone: string | null; admin_last_login: string | null; members: number; branches: number;
  location?: string | null; size_category?: string | null; is_active?: boolean; suspended_at?: string | null; suspended_reason?: string | null;
  plan?: string; expires_at?: string | null; is_complimentary?: boolean; billing_cycle?: string | null;
  contact_email?: string | null; contact_phone?: string | null; sms_sender_id?: string | null; plan_max_members?: number | null;
  status?: 'active' | 'expiring' | 'expired' | 'suspended' | 'inactive';
}
interface Counts { all: number; active: number; suspended: number; expired: number; expiring: number; inactive: number; }
interface ChurchDetails {
  church: Record<string, any>; signup_at: string | null; admins: any[]; stats: Record<string, any>; subscription: Record<string, any> | null;
}
type Tab = 'overview' | 'members' | 'branches' | 'payments';
type Filter = 'all' | 'active' | 'expiring' | 'expired' | 'suspended';

@Component({
  selector: 'app-all-churches',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div class="ac">
    <div class="head">
      <div><h1>All churches</h1>
        <p class="sub">Newest signups first. Click a church for its details, members and payments. Use the buttons on each church to change its subscription, edit it or suspend it.</p></div>
      <button type="button" class="b" (click)="openCreate()">+ Add church</button>
    </div>

    <div class="ok" *ngIf="notice">{{ notice }}</div>
    <div class="err" *ngIf="error">{{ error }}</div>

    <div class="chips" *ngIf="counts">
      <button type="button" *ngFor="let f of filters" [class.on]="filter === f.key" (click)="setFilter(f.key)">{{ f.label }} <b>{{ countOf(f.key) }}</b></button>
    </div>

    <div class="bar">
      <input type="search" [(ngModel)]="search" (ngModelChange)="onSearch()" placeholder="Search church, location, admin name or email">
      <span class="muted" *ngIf="total !== null">{{ total }} church{{ total === 1 ? '' : 'es' }}</span>
      <button type="button" class="b sec" [disabled]="exporting || !total" (click)="exportContacts()">{{ exporting ? 'Preparing…' : 'Export contacts (CSV)' }}</button>
    </div>
    <div class="ok" *ngIf="exportMsg">{{ exportMsg }}</div>

    <div class="empty" *ngIf="loading && !rows.length">Loading…</div>
    <div class="empty" *ngIf="!loading && !rows.length && !error">No churches found.</div>

    <div class="tablewrap" *ngIf="rows.length">
      <table class="list">
        <thead><tr><th>Church</th><th>Joined</th><th>Admin</th><th>Phone</th><th>Plan</th><th>Size at signup</th><th class="n">Members</th><th class="n">Branches</th><th></th></tr></thead>
        <tbody>
          <tr *ngFor="let r of rows" (click)="openPanel(r)" tabindex="0" (keydown.enter)="openPanel(r)">
            <td data-label="Church"><strong>{{ r.name }}</strong><span class="new" *ngIf="isNew(r)">New</span>
              <span class="st" [ngClass]="r.status || 'active'" *ngIf="r.status && r.status !== 'active'">{{ statusLabel(r.status) }}</span>
              <span class="muted em" *ngIf="r.location">{{ r.location }}</span></td>
            <td data-label="Joined">{{ r.signup_at ? (r.signup_at | date:'d MMM y, h:mm a') : '—' }}</td>
            <td data-label="Admin"><span class="cell">{{ r.admin_name || '—' }}<span class="muted em">{{ r.admin_email }}</span></span></td>
            <td data-label="Phone">{{ r.admin_phone || '—' }}</td>
            <td data-label="Plan"><span class="cell"><span class="plan" [ngClass]="'p-' + (r.plan || 'free')">{{ planName(r.plan) }}</span><span class="muted em">{{ expiryLabel(r) }}</span></span></td>
            <td data-label="Size at signup">{{ sizeText(r.size_category) || '—' }}</td>
            <td data-label="Members" class="n">{{ r.members }}<span class="muted" *ngIf="limitOf(r) !== null"> / {{ limitOf(r) }}</span></td>
            <td data-label="Branches" class="n">{{ r.branches }}</td>
            <td class="acts" (click)="$event.stopPropagation()">
              <button type="button" class="m" (click)="openSub(r)">Subscription</button>
              <button type="button" class="m" (click)="openEdit(r)">Edit</button>
              <button type="button" class="m red" *ngIf="r.is_active !== false" (click)="openSuspend(r)">Suspend</button>
              <button type="button" class="m" *ngIf="r.is_active === false" (click)="reactivate(r)">Reactivate</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="more" *ngIf="rows.length < (total || 0)"><button type="button" class="b sec" [disabled]="loading" (click)="load(false)">{{ loading ? 'Loading…' : 'Load more' }}</button></div>

    <!-- ═════ details panel ═════ -->
    <div class="shade" *ngIf="sel" (click)="close()"></div>
    <aside class="panel" *ngIf="sel" role="dialog" aria-modal="true">
      <div class="phead">
        <div><h2>{{ sel.name }} <span class="st" [ngClass]="sel.status || 'active'" *ngIf="sel.status && sel.status !== 'active'">{{ statusLabel(sel.status) }}</span></h2>
          <div class="muted">{{ sel.location || 'Location not set' }}</div>
          <div class="muted" *ngIf="d">Joined {{ d.signup_at ? (d.signup_at | date:'EEEE, d MMMM y, h:mm a') : 'unknown' }}<span *ngIf="d.signup_at"> · {{ ago(d.signup_at) }}</span></div></div>
        <button type="button" class="x" aria-label="Close" (click)="close()">&times;</button>
      </div>
      <div class="pacts">
        <button type="button" class="b" (click)="openSub(sel)">Subscription</button>
        <button type="button" class="b sec" (click)="openEdit(sel)">Edit</button>
        <button type="button" class="b sec red" *ngIf="sel.is_active !== false" (click)="openSuspend(sel)">Suspend</button>
        <button type="button" class="b sec" *ngIf="sel.is_active === false" (click)="reactivate(sel)">Reactivate</button>
      </div>
      <div class="susnote" *ngIf="sel.suspended_at">⏸ <b>Suspended</b> {{ sel.suspended_at | date:'mediumDate' }}. Reason shown to the church: {{ sel.suspended_reason }}</div>

      <div class="tabs">
        <button type="button" *ngFor="let t of tabList" [class.on]="tab === t.key" (click)="setTab(t.key)">{{ t.label }}<span *ngIf="t.key === 'members' && membersTotal"> ({{ membersTotal }})</span></button>
      </div>
      <div class="empty" *ngIf="dLoading">Loading details…</div>
      <div class="err" *ngIf="dError">{{ dError }}</div>

      <!-- OVERVIEW -->
      <ng-container *ngIf="tab === 'overview' && d">
        <h3>Contact</h3>
        <div class="card" *ngFor="let a of d.admins">
          <div><strong>{{ a.name || '—' }}</strong> <span class="chip">{{ roleLabel(a.role) }}</span></div>
          <div class="muted">{{ a.email }}</div>
          <div *ngIf="a.phone; else noPhone" class="phone">
            📞 <a [href]="'tel:' + a.phone">{{ a.phone }}</a>
            · <a [href]="wa(a.phone)" target="_blank" rel="noopener">WhatsApp</a>
          </div>
          <ng-template #noPhone><div class="muted">No phone number on this account.</div></ng-template>
          <div class="muted">Signed up {{ a.signed_up_at ? (a.signed_up_at | date:'d MMM y, h:mm a') : '—' }} · Last sign-in {{ a.last_sign_in_at ? (a.last_sign_in_at | date:'d MMM y, h:mm a') : 'never' }}</div>
        </div>
        <div class="muted" *ngIf="!d.admins.length">No admin accounts found.</div>

        <h3>Signup &amp; plan</h3>
        <div class="card">
          <div class="kv"><span>Size chosen at signup</span><b>{{ sizeText(sel.size_category) || '—' }}</b></div>
          <div class="kv"><span>Members now</span><b>{{ sel.members }}<span *ngIf="limitOf(sel) !== null"> of {{ limitOf(sel) }} allowed</span></b></div>
          <div class="kv"><span>Plan</span><b>{{ planName(sel.plan) }}<span *ngIf="sel.is_complimentary"> (complimentary)</span><span *ngIf="sel.billing_cycle"> · {{ sel.billing_cycle }}</span></b></div>
          <div class="kv"><span>Expires</span><b>{{ expiryLabel(sel) }}<span *ngIf="sel.expires_at"> · {{ sel.expires_at | date:'d MMM y' }}</span></b></div>
          <div class="kv"><span>Church contact</span><b>{{ sel.contact_email || '—' }}<span *ngIf="sel.contact_phone"> · {{ sel.contact_phone }}</span></b></div>
          <div class="kv" *ngIf="sel.sms_sender_id"><span>SMS sender ID</span><b>{{ sel.sms_sender_id }}</b></div>
        </div>

        <h3>Activity</h3>
        <div class="grid">
          <div class="stat" *ngFor="let s of statCards()"><div class="v">{{ s.v }}</div><div class="l">{{ s.l }}</div></div>
        </div>

        <h3>Subscription record</h3>
        <div class="card" *ngIf="subRows().length; else noSub">
          <div class="kv" *ngFor="let kv of subRows()"><span>{{ kv[0] }}</span><b>{{ kv[1] }}</b></div>
        </div>
        <ng-template #noSub><div class="muted">No separate subscription record. The plan above comes from the church itself.</div></ng-template>

        <h3>All church fields</h3>
        <div class="card">
          <div class="kv" *ngFor="let kv of churchRows()"><span>{{ kv[0] }}</span><b>{{ kv[1] }}</b></div>
        </div>
      </ng-container>

      <!-- MEMBERS -->
      <ng-container *ngIf="tab === 'members'">
        <div class="mbar">
          <input type="search" placeholder="Search members by name, phone or email" [(ngModel)]="memberSearch" (ngModelChange)="onMemberSearch()">
          <select *ngIf="summary?.branches?.length" [(ngModel)]="memberBranch" (ngModelChange)="memberPage = 0; loadMembers()">
            <option value="">All branches</option>
            <option *ngFor="let b of summary.branches" [value]="b.id">{{ b.name }}</option>
          </select>
          <button type="button" class="b sec" (click)="exportMembersCsv()">Export CSV</button>
        </div>
        <div class="muted">Showing {{ members.length }} of {{ membersFiltered }}<span *ngIf="memberSearch"> (filtered from {{ membersTotal }})</span></div>
        <div class="empty" *ngIf="membersLoading">Loading members…</div>
        <div class="mlist" *ngIf="!membersLoading">
          <div class="mrow" *ngFor="let m of members">
            <div><strong>{{ m.first_name }} {{ m.last_name }}</strong> <span class="chip">{{ m.membership_status }}</span>
              <div class="muted">{{ m.member_number || '—' }} · {{ m.branch_name || 'Main church' }} · joined {{ m.join_date ? (m.join_date | date:'d MMM y') : '—' }}</div></div>
            <div class="muted r">{{ m.phone_primary || '—' }}<br>{{ m.email || '' }}</div>
          </div>
          <div class="empty" *ngIf="!members.length">No members found.</div>
        </div>
        <div class="pager" *ngIf="membersFiltered > memberPageSize">
          <button type="button" class="b sec" [disabled]="memberPage === 0" (click)="changeMemberPage(-1)">Previous</button>
          <span>Page {{ memberPage + 1 }} of {{ memberPageCount }}</span>
          <button type="button" class="b sec" [disabled]="memberPage + 1 >= memberPageCount" (click)="changeMemberPage(1)">Next</button>
        </div>
      </ng-container>

      <!-- BRANCHES & STAFF -->
      <ng-container *ngIf="tab === 'branches'">
        <div class="empty" *ngIf="sumLoading">Loading…</div>
        <div class="err" *ngIf="sumError">{{ sumError }}</div>
        <ng-container *ngIf="summary">
          <div class="grid">
            <div class="stat"><div class="v">{{ summary.members_total ?? '—' }}</div><div class="l">Members</div></div>
            <div class="stat"><div class="v">{{ summary.members_active ?? '—' }}</div><div class="l">Active members</div></div>
            <div class="stat"><div class="v">{{ summary.branches?.length || 0 }}</div><div class="l">Branches</div></div>
            <div class="stat"><div class="v">{{ summary.staff?.length || 0 }}</div><div class="l">Staff accounts</div></div>
          </div>
          <h3>Branches ({{ summary.branches?.length || 0 }})</h3>
          <div class="muted" *ngIf="!summary.branches?.length">No branches.</div>
          <div class="card" *ngFor="let b of summary.branches">
            <div><strong>{{ b.name }}</strong> <span class="chip">{{ b.is_active === false ? 'Inactive' : 'Active' }}</span></div>
            <div class="muted">{{ b.city || b.address || '—' }} · {{ b.phone || b.email || '—' }}</div>
            <div class="muted" *ngIf="b.pastor_name">Pastor: {{ b.pastor_name }} {{ b.pastor_phone }} {{ b.pastor_email }}</div>
            <div class="muted">{{ b.members_active }} active / {{ b.members_total }} members
              <a href="javascript:void(0)" (click)="viewBranchMembers(b.id)">View members</a></div>
          </div>
          <div class="muted" *ngIf="summary.members_no_branch !== undefined">Main church (not in a branch): <b>{{ summary.members_no_branch }}</b> members</div>
          <h3>Staff accounts</h3>
          <div class="card" *ngFor="let u of summary.staff">
            <div><strong>{{ u.full_name }}</strong> <span class="chip">{{ roleLabel(u.role) }}</span></div>
            <div class="muted">{{ u.email }} · {{ u.phone || '—' }}</div>
          </div>
          <div class="muted" *ngIf="!summary.staff?.length">No staff accounts.</div>
        </ng-container>
      </ng-container>

      <!-- PAYMENTS -->
      <ng-container *ngIf="tab === 'payments'">
        <div class="empty" *ngIf="sumLoading">Loading…</div>
        <div class="err" *ngIf="sumError">{{ sumError }}</div>
        <ng-container *ngIf="summary">
          <div class="muted" *ngIf="!summary.payments?.length">No payments yet.</div>
          <div class="card" *ngFor="let p of summary.payments">
            <div class="kv"><span>{{ p.created_at | date:'d MMM y' }}</span><b>GHS {{ (p.amount_paid || p.amount || 0) | number:'1.2-2' }}</b></div>
            <div class="muted">{{ planName(p.plan_id) }} · {{ p.billing_cycle || (p.duration_months + ' mo') }} · {{ p.status }}</div>
          </div>
        </ng-container>
      </ng-container>
    </aside>

    <!-- ═════ add / edit church ═════ -->
    <div class="shade hi" *ngIf="form" (click)="closeForm()"></div>
    <div class="modal" *ngIf="form" role="dialog" aria-modal="true">
      <h2>{{ formId ? 'Edit church' : 'Add church' }}</h2>
      <label>Church name *</label><input [(ngModel)]="form.name" placeholder="Church name">
      <label>Location *</label><input [(ngModel)]="form.location" placeholder="City, Country">
      <label>Church size (chosen at signup)</label>
      <select [(ngModel)]="form.size_category">
        <option value="">Select size</option>
        <option *ngIf="legacySize(form.size_category)" [value]="form.size_category">{{ sizeText(form.size_category) }} (old choice)</option>
        <option *ngFor="let o of sizes" [value]="o.value">{{ o.label }}</option>
      </select>
      <label>Contact email</label><input type="email" [(ngModel)]="form.contact_email" placeholder="church@example.com">
      <label>Contact phone</label><input type="tel" [(ngModel)]="form.contact_phone" placeholder="+233 XX XXX XXXX">
      <ng-container *ngIf="formId">
        <label>Enabled features</label>
        <label class="check" *ngFor="let f of featureList"><input type="checkbox" [checked]="form.enabled_features.includes(f.key)" (change)="toggleFeature(f.key, $event)"> {{ f.label }}</label>
        <label>Custom SMS sender ID <span class="muted">(optional, max 11 characters; blank = {{ defaultSenderId }})</span></label>
        <input [(ngModel)]="form.sms_sender_id" maxlength="11" [placeholder]="defaultSenderId + ' (platform default)'">
        <div class="muted">Hubtel: any name works at once. GiantSMS: the name must be approved on the account first.</div>
      </ng-container>
      <div class="err" *ngIf="formError">{{ formError }}</div>
      <div class="actions"><button type="button" class="b sec" (click)="closeForm()" [disabled]="busy">Cancel</button>
        <button type="button" class="b" [disabled]="busy || form.name.trim().length < 2" (click)="saveForm()">{{ busy ? 'Saving…' : (formId ? 'Update church' : 'Create church') }}</button></div>
    </div>

    <!-- ═════ subscription ═════ -->
    <div class="shade hi" *ngIf="subFor" (click)="closeSub()"></div>
    <div class="modal wide" *ngIf="subFor" role="dialog" aria-modal="true">
      <h2>Manage subscription</h2><div class="muted">{{ subFor.name }} · now on {{ planName(subFor.plan) }} · {{ expiryLabel(subFor) }}</div>
      <div class="usage" *ngIf="usage">
        <span>{{ usage.members }} members</span><span>{{ usage.branches }} branches</span><span>{{ usage.users }} users</span>
        <span>{{ usage.events }} events</span><span>{{ usage.ministries }} departments</span><span>{{ usage.forms }} forms</span>
      </div>
      <div class="muted" *ngIf="usageLoading">Loading usage…</div>
      <label>Select plan</label>
      <label class="plan-opt" *ngFor="let p of plans" [class.sel]="subForm.plan_id === p.id">
        <input type="radio" name="plan" [value]="p.id" [(ngModel)]="subForm.plan_id">
        <span><b>{{ p.name }}</b> <span class="muted">{{ p.price_monthly === 0 ? 'Free' : (p.currency || 'GHS') + ' ' + p.price_monthly + '/mo' }}</span>
          <span class="muted"> · {{ p.max_members ?? '∞' }} members · {{ p.max_branches ?? '∞' }} branches · {{ p.max_users ?? '∞' }} users</span></span>
      </label>
      <ng-container *ngIf="subForm.plan_id !== 'free'">
        <label>Duration</label>
        <select [(ngModel)]="subForm.duration_months"><option *ngFor="let o of durations" [ngValue]="o.value">{{ o.label }}</option></select>
        <label>Payment reference</label><input [(ngModel)]="subForm.payment_reference" placeholder="e.g. Paystack reference or MoMo ID">
        <label class="check"><input type="checkbox" [(ngModel)]="subForm.complimentary"> Complimentary (no payment, never expires)</label>
      </ng-container>
      <label>Billing email</label><input type="email" [(ngModel)]="subForm.billing_email" placeholder="billing@church.org">
      <div class="err" *ngIf="formError">{{ formError }}</div>
      <div class="actions"><button type="button" class="b sec" (click)="closeSub()" [disabled]="busy">Cancel</button>
        <button type="button" class="b" [disabled]="busy" (click)="saveSub()">{{ busy ? 'Saving…' : 'Save subscription' }}</button></div>
    </div>

    <!-- ═════ suspend ═════ -->
    <div class="shade hi" *ngIf="susFor" (click)="closeSuspend()"></div>
    <div class="modal" *ngIf="susFor" role="dialog" aria-modal="true">
      <h2>Suspend {{ susFor.name }}?</h2>
      <p class="muted">Its users are signed out and cannot sign in again until you reactivate it. They will see the reason below.</p>
      <label>Reason shown to the church *</label>
      <textarea rows="3" maxlength="300" [(ngModel)]="susReason" placeholder="e.g. Subscription unpaid since September"></textarea>
      <div class="muted r">{{ susReason.trim().length }}/300</div>
      <div class="err" *ngIf="formError">{{ formError }}</div>
      <div class="actions"><button type="button" class="b sec" (click)="closeSuspend()" [disabled]="busy">Cancel</button>
        <button type="button" class="b danger" [disabled]="busy || susReason.trim().length < 3" (click)="confirmSuspend()">{{ busy ? 'Suspending…' : 'Suspend church' }}</button></div>
    </div>
  </div>
  `,
  styles: [`
    .ac{padding:20px;max-width:1280px;margin:0 auto;box-sizing:border-box;color:#1f2937}
    .head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;flex-wrap:wrap}
    h1{font-size:22px;margin:0 0 4px;color:#111827} .sub{color:#6b7280;font-size:14px;margin:0 0 14px;max-width:640px}
    .ok{background:#d1fae5;color:#065f46;padding:9px 12px;border-radius:8px;margin:0 0 12px}
    .chips{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}
    .chips button{border:0;background:#f3f4f6;color:#374151;padding:7px 13px;border-radius:999px;font-weight:600;font-size:13px;cursor:pointer}
    .chips button.on{background:#5b2bb5;color:#fff} .chips b{margin-left:4px;opacity:.8}
    .bar{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:14px}
    .bar input{flex:1;min-width:200px;max-width:420px;border:1px solid #d1d5db;border-radius:10px;padding:10px 12px;font:inherit;box-sizing:border-box}
    .muted{color:#6b7280;font-size:12.5px} .r{text-align:right} .empty{padding:28px;text-align:center;color:#6b7280}
    .err{background:#fee2e2;color:#991b1b;padding:9px 12px;border-radius:8px;margin:8px 0;font-size:14px}
    .tablewrap{background:#fff;border:1px solid #e5e7eb;border-radius:14px;overflow:auto}
    table.list{width:100%;border-collapse:collapse}
    .list th{background:#f9fafb;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:.04em;text-align:left;padding:10px 12px;white-space:nowrap}
    .list td{padding:12px;border-top:1px solid #f1f5f9;font-size:14px;vertical-align:top}
    .list tbody tr{cursor:pointer} .list tbody tr:hover,.list tbody tr:focus{background:#faf5ff;outline:none}
    .n{text-align:right} .em{display:block;overflow-wrap:anywhere}
    .new{margin-left:8px;background:#d1fae5;color:#065f46;font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px}
    .st{margin-left:8px;font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:#f3f4f6;color:#4b5563}
    .st.suspended{background:#fee2e2;color:#991b1b} .st.expired{background:#fef3c7;color:#92400e} .st.expiring{background:#ffedd5;color:#9a3412} .st.inactive{background:#e5e7eb;color:#374151}
    .plan{display:inline-block;font-size:12px;font-weight:700;padding:2px 10px;border-radius:999px;background:#f3f4f6;color:#374151}
    .plan.p-starter{background:#dbeafe;color:#1e40af} .plan.p-growth{background:#ede9fe;color:#5b21b6} .plan.p-pro,.plan.p-large,.plan.p-network,.plan.p-enterprise{background:#fef3c7;color:#92400e}
    .acts{white-space:nowrap} .m{border:1px solid #d1d5db;background:#fff;border-radius:8px;padding:5px 10px;font-size:12.5px;font-weight:600;cursor:pointer;margin:0 4px 4px 0;color:#374151}
    .m.red,.b.red{color:#b91c1c}
    .more{text-align:center;margin:14px 0}
    .b{background:#5b2bb5;color:#fff;border:0;border-radius:8px;padding:9px 16px;font-weight:600;cursor:pointer;font-size:14px}
    .b.sec{background:#fff;color:#374151;border:1px solid #d1d5db} .b.danger{background:#b91c1c} .b:disabled{opacity:.5;cursor:not-allowed}
    .shade{position:fixed;inset:0;background:rgba(17,24,39,.45);z-index:900} .shade.hi{z-index:1000}
    .panel{position:fixed;top:0;right:0;bottom:0;width:min(600px,100%);background:#f9fafb;z-index:901;overflow-y:auto;padding:18px 18px 40px;box-sizing:border-box;box-shadow:-8px 0 30px rgba(0,0,0,.15)}
    .phead{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}
    .phead h2{margin:0 0 4px;font-size:20px;word-break:break-word}
    .pacts{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}
    .susnote{background:#fee2e2;color:#7f1d1d;border-radius:10px;padding:9px 12px;font-size:13.5px;margin-bottom:10px}
    .tabs{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 4px}
    .tabs button{border:0;background:#e5e7eb;color:#374151;padding:7px 13px;border-radius:999px;font-weight:600;font-size:13px;cursor:pointer}
    .tabs button.on{background:#5b2bb5;color:#fff}
    .x{border:0;background:#fff;width:36px;height:36px;border-radius:50%;font-size:22px;cursor:pointer;flex:0 0 auto}
    h3{font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:#6b7280;margin:22px 0 8px}
    .card{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:12px 14px;margin-bottom:10px;display:grid;gap:4px;font-size:14px}
    .chip{background:#f3f4f6;color:#4b5563;font-size:11.5px;padding:2px 8px;border-radius:999px;font-weight:600}
    .phone a{color:#5b2bb5;font-weight:600;text-decoration:none}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
    .stat{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:12px 14px}
    .stat .v{font-size:20px;font-weight:700;color:#111827;word-break:break-word} .stat .l{font-size:12px;color:#6b7280;margin-top:2px}
    .kv{display:flex;justify-content:space-between;gap:14px;padding:4px 0;border-bottom:1px dashed #eef0f3;font-size:13.5px}
    .kv:last-child{border-bottom:0} .kv span{color:#6b7280;flex:0 0 40%} .kv b{font-weight:600;text-align:right;word-break:break-word}
    .mbar{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0} .mbar input{flex:1;min-width:160px} .mbar input,.mbar select{border:1px solid #d1d5db;border-radius:8px;padding:8px 10px;font:inherit;background:#fff;box-sizing:border-box}
    .mrow{display:flex;justify-content:space-between;gap:10px;background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;margin-top:8px;font-size:14px;flex-wrap:wrap}
    .pager{display:flex;gap:10px;align-items:center;justify-content:center;margin:14px 0}
    .modal{position:fixed;z-index:1001;left:50%;top:50%;transform:translate(-50%,-50%);width:min(520px,calc(100% - 24px));max-height:calc(100vh - 24px);overflow-y:auto;background:#fff;border-radius:16px;padding:18px;box-sizing:border-box}
    .modal.wide{width:min(640px,calc(100% - 24px))} .modal h2{margin:0 0 6px;font-size:19px}
    .modal label:not(.check):not(.plan-opt){display:block;font-size:13px;font-weight:600;margin:12px 0 4px}
    .modal input:not([type=checkbox]):not([type=radio]),.modal select,.modal textarea{width:100%;box-sizing:border-box;border:1px solid #d1d5db;border-radius:8px;padding:9px 10px;font:inherit}
    .check{display:flex;gap:8px;align-items:center;font-size:13.5px;margin:8px 0;cursor:pointer} .check input{width:auto}
    .plan-opt{display:flex;gap:10px;align-items:flex-start;border:1px solid #e5e7eb;border-radius:10px;padding:9px 12px;margin:6px 0;cursor:pointer;font-size:13.5px} .plan-opt.sel{border-color:#5b2bb5;background:#faf5ff} .plan-opt input{margin-top:3px}
    .usage{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0} .usage span{background:#f3f4f6;border-radius:999px;padding:3px 10px;font-size:12.5px;font-weight:600}
    .actions{display:flex;gap:8px;justify-content:flex-end;margin-top:14px}
    @media(max-width:900px){
      .ac{padding:14px}
      .list thead{display:none}
      .list,.list tbody,.list tr,.list td{display:block;width:100%;box-sizing:border-box}
      .tablewrap{background:transparent;border:0;overflow:visible}
      .list tbody tr{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:10px 14px;margin-bottom:10px}
      .list td{border:0;padding:4px 0;display:flex;justify-content:space-between;gap:12px;text-align:right;min-width:0}
      .list td:before{content:attr(data-label);color:#6b7280;font-size:12px;font-weight:600;text-align:left;flex:0 0 32%}
      .list td .cell{min-width:0;flex:1 1 auto;display:block;text-align:right;overflow-wrap:anywhere;word-break:break-word}
      .list td[data-label="Church"]{font-size:16px;text-align:left;display:block;padding-bottom:6px} .list td[data-label="Church"]:before{display:none}
      .list td.acts{display:flex;flex-wrap:wrap;justify-content:flex-start;padding-top:8px} .list td.acts:before{display:none}
    }
  `],
})
export class AllChurchesComponent implements OnInit {
  rows: ChurchRow[] = []; total: number | null = null; counts: Counts | null = null;
  loading = false; error = ''; notice = ''; search = ''; filter: Filter = 'all'; exporting = false; exportMsg = '';
  private readonly pageSize = 50; private timer: any;
  filters: { key: Filter; label: string }[] = [
    { key: 'all', label: 'All' }, { key: 'active', label: 'Active' }, { key: 'expiring', label: 'Expiring soon' },
    { key: 'expired', label: 'Expired' }, { key: 'suspended', label: 'Suspended' },
  ];
  sizes = CHURCH_SIZE_OPTIONS;
  featureList = [{ key: 'reports', label: 'Reports & School Module' }, { key: 'voting', label: 'Voting & Nominations' }, { key: 'job_hub', label: 'Job Hub' }];
  durations = [{ value: 1, label: '1 Month' }, { value: 3, label: '3 Months' }, { value: 6, label: '6 Months' }, { value: 12, label: '12 Months (1 Year)' }];
  plans: SubscriptionPlan[] = []; defaultSenderId = 'CHURCHMAN';

  // details panel
  sel: ChurchRow | null = null; d: ChurchDetails | null = null; dLoading = false; dError = '';
  tab: Tab = 'overview';
  tabList: { key: Tab; label: string }[] = [{ key: 'overview', label: 'Overview' }, { key: 'members', label: 'Members' }, { key: 'branches', label: 'Branches & staff' }, { key: 'payments', label: 'Payments' }];
  summary: any = null; sumLoading = false; sumError = '';
  members: any[] = []; membersTotal = 0; membersFiltered = 0; memberSearch = ''; memberPage = 0; memberBranch = ''; membersLoading = false;
  readonly memberPageSize = 25; private mTimer: any;

  // forms
  form: { name: string; location: string; size_category: string; contact_email: string; contact_phone: string; enabled_features: string[]; sms_sender_id: string } | null = null;
  formId: string | null = null; formError = ''; busy = false;
  subFor: ChurchRow | null = null; subForm = { plan_id: 'free', duration_months: 1, payment_reference: '', billing_email: '', complimentary: false };
  usage: any = null; usageLoading = false;
  susFor: ChurchRow | null = null; susReason = '';

  constructor(private supabase: SupabaseService, private admin: AdminService, private subs: SubscriptionService, private sms: SmsSettingsService) {}

  ngOnInit(): void {
    this.load(true);
    this.subs.getPlans().subscribe({ next: (p) => (this.plans = p), error: () => {} });
    this.sms.getSettings().subscribe({ next: (s: any) => (this.defaultSenderId = s.defaultSenderId || this.defaultSenderId), error: () => {} });
  }

  // ───────── list ─────────
  onSearch(): void { clearTimeout(this.timer); this.timer = setTimeout(() => this.load(true), 300); }
  setFilter(f: Filter): void { this.filter = f; this.load(true); }
  countOf(f: Filter): number { const c = this.counts; return !c ? 0 : f === 'all' ? c.all : f === 'active' ? c.active : f === 'expiring' ? c.expiring : f === 'expired' ? c.expired : c.suspended; }

  async load(reset: boolean): Promise<void> {
    if (this.loading) return;
    this.loading = true; this.error = '';
    try {
      const offset = reset ? 0 : this.rows.length;
      const { data, error } = await this.supabase.client.rpc('admin_list_churches', {
        p_search: this.search.trim() || null, p_limit: this.pageSize, p_offset: offset, p_status: this.filter,
      });
      if (error) throw new Error(error.message);
      const res = data as { total: number; counts: Counts; rows: ChurchRow[] };
      this.rows = reset ? res.rows : [...this.rows, ...res.rows];
      this.total = res.total; this.counts = res.counts;
      if (this.sel) { const fresh = this.rows.find((x) => x.id === this.sel!.id); if (fresh) this.sel = fresh; }
    } catch (e: any) { this.error = e?.message || 'Could not load churches. Run admin_churches_v2.sql first.'; }
    this.loading = false;
  }
  private flash(msg: string): void { this.notice = msg; setTimeout(() => { if (this.notice === msg) this.notice = ''; }, 5000); }

  // ───────── helpers ─────────
  isNew(r: ChurchRow): boolean { return !!r.signup_at && Date.now() - new Date(r.signup_at).getTime() < 7 * 86400000; }
  planName(id?: string | null): string { const i = id || 'free'; return this.plans.find((p) => p.id === i)?.name || i.charAt(0).toUpperCase() + i.slice(1); }
  limitOf(r: ChurchRow): number | null { if (r.plan_max_members) return r.plan_max_members; const p = this.plans.find((x) => x.id === (r.plan || 'free')); return p?.max_members ?? null; }
  sizeText(v?: string | null): string { return churchSizeLabel(v); }
  legacySize(v: string): boolean { return !!v && !CHURCH_SIZE_OPTIONS.some((o) => o.value === v); }
  statusLabel(s: string): string { return ({ suspended: 'Suspended', inactive: 'Inactive', expired: 'Expired', expiring: 'Expiring soon', active: 'Active' } as any)[s] || s; }
  expiryLabel(r: ChurchRow): string {
    if (r.is_complimentary) return 'Complimentary';
    if ((r.plan || 'free') === 'free') return 'Free plan';
    if (!r.expires_at) return 'No expiry';
    const days = Math.ceil((new Date(r.expires_at).getTime() - Date.now()) / 86400000);
    return days < 0 ? 'Expired ' + Math.abs(days) + 'd ago' : days <= 30 ? 'Expires in ' + days + 'd' : 'Active';
  }
  ago(iso: string): string {
    const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    if (days < 1) return 'today'; if (days === 1) return 'yesterday';
    if (days < 60) return days + ' days ago'; return Math.floor(days / 30) + ' months ago';
  }
  roleLabel(r: string): string { return (r || '').replace(/_/g, ' '); }
  wa(phone: string): string {
    let n = String(phone).replace(/[^\d+]/g, '').replace(/^\+/, '');
    if (n.startsWith('0')) n = '233' + n.slice(1);
    return 'https://wa.me/' + n;
  }

  // ───────── details panel ─────────
  async openPanel(r: ChurchRow, tab: Tab = 'overview'): Promise<void> {
    this.sel = r; this.d = null; this.dError = ''; this.tab = tab; this.summary = null; this.sumError = '';
    this.members = []; this.membersTotal = r.members || 0; this.membersFiltered = 0; this.memberSearch = ''; this.memberPage = 0; this.memberBranch = '';
    this.dLoading = true;
    try {
      const { data, error } = await this.supabase.client.rpc('admin_get_church_details', { p_church: r.id });
      if (error) throw new Error(error.message);
      this.d = data as ChurchDetails;
    } catch (e: any) { this.dError = e?.message || 'Could not load details.'; }
    this.dLoading = false;
    this.loadSummary(r.id);
    if (tab === 'members') this.loadMembers();
  }
  close(): void { this.sel = null; this.d = null; this.summary = null; }
  setTab(t: Tab): void { this.tab = t; if (t === 'members' && !this.members.length && !this.membersLoading) this.loadMembers(); }

  private async loadSummary(id: string): Promise<void> {
    this.sumLoading = true; this.sumError = '';
    try { this.summary = await firstValueFrom(this.admin.getChurchSummary(id)); }
    catch (e: any) { this.sumError = e?.message || 'Could not load branches, staff and payments.'; }
    this.sumLoading = false;
  }

  async loadMembers(): Promise<void> {
    if (!this.sel) return;
    this.membersLoading = true;
    try {
      const r: any = await firstValueFrom(this.admin.getChurchMembers(this.sel.id, this.memberSearch, this.memberPageSize, this.memberPage * this.memberPageSize, this.memberBranch || null));
      this.members = r?.members || []; this.membersTotal = r?.total ?? 0; this.membersFiltered = r?.filtered ?? 0;
    } catch (e: any) { this.dError = e?.message || 'Could not load members.'; }
    this.membersLoading = false;
  }
  onMemberSearch(): void { clearTimeout(this.mTimer); this.mTimer = setTimeout(() => { this.memberPage = 0; this.loadMembers(); }, 350); }
  get memberPageCount(): number { return Math.max(1, Math.ceil(this.membersFiltered / this.memberPageSize)); }
  changeMemberPage(delta: number): void { const n = this.memberPage + delta; if (n < 0 || n >= this.memberPageCount) return; this.memberPage = n; this.loadMembers(); }
  viewBranchMembers(id: string): void { this.memberBranch = id; this.memberSearch = ''; this.memberPage = 0; this.tab = 'members'; this.loadMembers(); }

  async exportMembersCsv(): Promise<void> {
    if (!this.sel) return;
    try {
      const r: any = await firstValueFrom(this.admin.getChurchMembers(this.sel.id, this.memberSearch, 500, 0, this.memberBranch || null));
      const rows: any[] = r?.members || [];
      const header = ['Member No', 'First name', 'Last name', 'Email', 'Phone', 'Branch', 'Status', 'Joined'];
      const lines = rows.map((m) => [m.member_number, m.first_name, m.last_name, m.email, m.phone_primary, m.branch_name, m.membership_status, m.join_date].map((v) => this.csv(v)).join(','));
      this.download([header.join(','), ...lines].join('\r\n'), `${(this.sel.name || 'church').replace(/[^a-z0-9]+/gi, '-')}-members.csv`);
    } catch (e: any) { this.dError = e?.message || 'Export failed.'; }
  }

  private num(v: any): string { return v === null || v === undefined ? '—' : Number(v).toLocaleString(); }
  statCards(): { l: string; v: string }[] {
    const s = this.d?.stats || {};
    return [
      { l: 'Members', v: this.num(s['members']) }, { l: 'Added in last 30 days', v: this.num(s['members_30d']) },
      { l: 'Branches', v: this.num(s['branches']) }, { l: 'User accounts', v: this.num(s['users']) },
      { l: 'Giving records', v: this.num(s['giving_count']) },
      { l: 'Total giving recorded', v: s['giving_total'] == null ? '—' : Number(s['giving_total']).toLocaleString(undefined, { maximumFractionDigits: 2 }) },
      { l: 'Last giving date', v: s['last_giving_date'] || '—' },
      { l: 'SMS sent', v: this.num(s['sms_sent']) }, { l: 'Emails sent', v: this.num(s['emails_sent']) },
      { l: 'Events', v: this.num(s['events']) }, { l: 'Attendance records', v: this.num(s['attendance_records']) },
      { l: 'Prayer requests', v: this.num(s['prayer_requests']) },
      { l: 'Last sign-in (any user)', v: s['last_login_at'] ? new Date(s['last_login_at']).toLocaleString() : 'never' },
    ];
  }
  private pretty(k: string): string { return k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()); }
  private show(v: any): string {
    if (v === null || v === undefined || v === '') return '—';
    if (typeof v === 'object') return JSON.stringify(v);
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return new Date(v).toLocaleString();
    return String(v);
  }
  subRows(): [string, string][] {
    const s = this.d?.subscription; if (!s) return [];
    return Object.entries(s).filter(([k]) => !/^(id|church_id)$/.test(k)).map(([k, v]) => [this.pretty(k), this.show(v)]);
  }
  churchRows(): [string, string][] {
    const c = this.d?.church || {};
    return Object.entries(c).filter(([k]) => k !== 'id').map(([k, v]) => [this.pretty(k), this.show(v)]);
  }

  // ───────── add / edit church ─────────
  private blankForm() { return { name: '', location: '', size_category: '', contact_email: '', contact_phone: '', enabled_features: [] as string[], sms_sender_id: '' }; }
  openCreate(): void { this.formId = null; this.form = this.blankForm(); this.formError = ''; }
  async openEdit(r: ChurchRow): Promise<void> {
    this.formId = r.id; this.formError = '';
    this.form = { ...this.blankForm(), name: r.name, location: r.location || '', size_category: r.size_category || '', contact_email: r.contact_email || '', contact_phone: r.contact_phone || '', sms_sender_id: r.sms_sender_id || '' };
    try {   // enabled_features is not in the list: read the full church record
      const { data } = await this.supabase.client.rpc('admin_get_church_details', { p_church: r.id });
      const f = (data as ChurchDetails | null)?.church?.['enabled_features'];
      if (this.form && this.formId === r.id) this.form.enabled_features = Array.isArray(f) ? f : [];
    } catch { /* keep going without it */ }
  }
  closeForm(): void { if (!this.busy) { this.form = null; this.formId = null; } }
  toggleFeature(key: string, ev: Event): void {
    if (!this.form) return;
    const on = (ev.target as HTMLInputElement).checked;
    this.form.enabled_features = on ? [...this.form.enabled_features, key] : this.form.enabled_features.filter((f) => f !== key);
  }
  async saveForm(): Promise<void> {
    if (!this.form || this.busy) return;
    this.busy = true; this.formError = '';
    try {
      const f = this.form;
      if (this.formId) {
        await firstValueFrom(this.admin.updateChurch(this.formId, { ...f, sms_sender_id: f.sms_sender_id?.trim().substring(0, 11) || null } as any));
        this.flash(`${f.name} updated.`);
      } else {
        await firstValueFrom(this.admin.createChurch({ name: f.name, location: f.location, size_category: f.size_category, contact_email: f.contact_email, contact_phone: f.contact_phone, enabled_features: f.enabled_features, is_active: true } as any));
        this.flash(`${f.name} created.`);
      }
      this.form = null; this.formId = null;
      await this.load(true);
    } catch (e: any) { this.formError = e?.message || 'Could not save.'; }
    this.busy = false;
  }

  // ───────── subscription ─────────
  async openSub(r: ChurchRow): Promise<void> {
    this.subFor = r; this.formError = ''; this.usage = null; this.usageLoading = true;
    this.subForm = { plan_id: r.plan || 'free', duration_months: 1, payment_reference: '', billing_email: r.contact_email || r.admin_email || '', complimentary: !!r.is_complimentary };
    try {   // saved billing email / reference are on the full church record
      const { data } = await this.supabase.client.rpc('admin_get_church_details', { p_church: r.id });
      const c = (data as ChurchDetails | null)?.church || {};
      if (this.subFor?.id === r.id) { this.subForm.payment_reference = c['payment_reference'] || ''; this.subForm.billing_email = c['billing_email'] || this.subForm.billing_email; }
    } catch { /* optional */ }
    try { this.usage = await firstValueFrom(this.admin.getChurchUsage(r.id)); } catch { /* optional */ }
    this.usageLoading = false;
  }
  closeSub(): void { if (!this.busy) this.subFor = null; }
  async saveSub(): Promise<void> {
    if (!this.subFor || this.busy) return;
    this.busy = true; this.formError = '';
    try {
      const f = this.subForm;
      await firstValueFrom(this.admin.updateChurchSubscription(this.subFor.id, f.plan_id, f.duration_months, f.payment_reference, f.billing_email, f.complimentary));
      this.flash(`Subscription updated to ${this.planName(f.plan_id)} for ${this.subFor.name}.`);
      this.subFor = null; await this.load(true);
    } catch (e: any) { this.formError = e?.message || 'Could not update the subscription.'; }
    this.busy = false;
  }

  // ───────── suspend / reactivate ─────────
  openSuspend(r: ChurchRow): void { this.susFor = r; this.susReason = ''; this.formError = ''; }
  closeSuspend(): void { if (!this.busy) this.susFor = null; }
  async confirmSuspend(): Promise<void> {
    if (!this.susFor || this.busy || this.susReason.trim().length < 3) return;
    this.busy = true; this.formError = '';
    try {
      await firstValueFrom(this.admin.suspendChurch(this.susFor.id, this.susReason.trim()));
      this.flash(`${this.susFor.name} suspended. Its users are signed out and will see your reason.`);
      this.susFor = null; await this.load(true);
    } catch (e: any) { this.formError = e?.message || 'Could not suspend.'; }
    this.busy = false;
  }
  async reactivate(r: ChurchRow): Promise<void> {
    if (!confirm(`Reactivate ${r.name}? Its users will be able to sign in again and everything will be as it was.`)) return;
    try { await firstValueFrom(this.admin.reactivateChurch(r.id)); this.flash(`${r.name} reactivated.`); await this.load(true); }
    catch (e: any) { this.error = e?.message || 'Could not reactivate.'; }
  }

  // ───────── export contacts for broadcasting ─────────
  /** Every church's main admin as a CSV the Members bulk upload accepts: first_name,last_name,phone,email,address (address = church name). */
  async exportContacts(): Promise<void> {
    if (this.exporting) return;
    this.exporting = true; this.error = ''; this.exportMsg = '';
    try {
      const all: ChurchRow[] = [];
      for (let offset = 0; offset < 20000; offset += 200) {
        const { data, error } = await this.supabase.client.rpc('admin_list_churches', { p_search: this.search.trim() || null, p_limit: 200, p_offset: offset, p_status: this.filter });
        if (error) throw new Error(error.message);
        const res = data as { total: number; rows: ChurchRow[] };
        all.push(...(res.rows || []));
        if (!res.rows?.length || all.length >= res.total) break;
      }
      const seen = new Set<string>(); const lines = ['first_name,last_name,phone,email,address']; let skipped = 0;
      for (const r of all) {
        const phone = this.cleanPhone(r.admin_phone); const email = (r.admin_email || '').trim().toLowerCase();
        if (!phone && !email) { skipped++; continue; }
        const key = phone || email; if (seen.has(key) || (email && seen.has(email))) { skipped++; continue; }
        seen.add(key); if (email) seen.add(email);
        const parts = (r.admin_name || '').trim().split(/\s+/).filter(Boolean);
        const first = parts.shift() || 'Pastor'; const last = parts.join(' ') || (r.name || '');
        lines.push([first, last, phone, email, r.name].map((v) => this.csv(v)).join(','));
      }
      this.download(lines.join('\r\n'), 'churchmann-church-contacts-' + new Date().toISOString().slice(0, 10) + '.csv');
      this.exportMsg = `Downloaded ${lines.length - 1} contacts` + (skipped ? ` (${skipped} left out: no phone or email, or a repeat).` : '.') + ' Import the file in your own church: Members > Bulk upload.';
    } catch (e: any) { this.error = e?.message || 'Could not export.'; }
    this.exporting = false;
  }
  private cleanPhone(raw: string | null): string {
    const s = (raw || '').replace(/[\s\-().]/g, '');
    if (/^\+?233\d{9}$/.test(s)) return '0' + s.replace(/^\+?233/, '');
    if (/^0\d{9}$/.test(s)) return s;
    if (/^\d{9}$/.test(s)) return '0' + s;
    return '';
  }
  private csv(v: any): string {
    let t = (v ?? '').toString().replace(/[\r\n]+/g, ' ').trim();
    if (/^[=+\-@]/.test(t)) t = "'" + t;          // stop spreadsheet formulas
    return /[",]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  }
  private download(text: string, name: string): void {
    const blob = new Blob(['﻿' + text + '\r\n'], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
}
