// src/app/features/admin/churches/all-churches.ts
// STANDALONE super-admin page: all churches, newest signups first, click a church for full details
// (signup date and time, admin phone, activity). Route it with loadComponent. Do NOT add to a module's `declarations`.
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SupabaseService } from '../../../core/services/supabase';

interface ChurchRow {
  id: string; name: string; signup_at: string | null; admin_name: string | null; admin_email: string | null;
  admin_phone: string | null; admin_last_login: string | null; members: number; branches: number;
}
interface ChurchDetails {
  church: Record<string, any>; signup_at: string | null; admins: any[]; stats: Record<string, any>; subscription: Record<string, any> | null;
}

@Component({
  selector: 'app-all-churches',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div class="ac">
    <h1>All churches</h1>
    <p class="sub">Newest signups first. Click a church to see when it joined, who runs it and how active it is.</p>

    <div class="bar">
      <input type="search" [(ngModel)]="search" (ngModelChange)="onSearch()" placeholder="Search church, admin name or email">
      <span class="muted" *ngIf="total !== null">{{ total }} church{{ total === 1 ? '' : 'es' }}</span>
    </div>
    <div class="err" *ngIf="error">{{ error }}</div>

    <div class="empty" *ngIf="loading && !rows.length">Loading…</div>
    <div class="empty" *ngIf="!loading && !rows.length && !error">No churches found.</div>

    <div class="tablewrap" *ngIf="rows.length">
      <table class="list">
        <thead><tr><th>Church</th><th>Joined</th><th>Admin</th><th>Phone</th><th class="n">Members</th><th class="n">Branches</th></tr></thead>
        <tbody>
          <tr *ngFor="let r of rows" (click)="open(r)" tabindex="0" (keydown.enter)="open(r)">
            <td data-label="Church"><strong>{{ r.name }}</strong><span class="new" *ngIf="isNew(r)">New</span></td>
            <td data-label="Joined">{{ r.signup_at ? (r.signup_at | date:'d MMM y, h:mm a') : '—' }}</td>
            <td data-label="Admin"><span class="cell">{{ r.admin_name || '—' }}<span class="muted em">{{ r.admin_email }}</span></span></td>
            <td data-label="Phone">{{ r.admin_phone || '—' }}</td>
            <td data-label="Members" class="n">{{ r.members }}</td>
            <td data-label="Branches" class="n">{{ r.branches }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="more" *ngIf="rows.length < (total || 0)"><button type="button" class="b sec" [disabled]="loading" (click)="load(false)">{{ loading ? 'Loading…' : 'Load more' }}</button></div>

    <!-- ═════ details ═════ -->
    <div class="shade" *ngIf="sel" (click)="close()"></div>
    <aside class="panel" *ngIf="sel" role="dialog" aria-modal="true">
      <div class="phead">
        <div><h2>{{ sel.name }}</h2><div class="muted" *ngIf="d">Joined {{ d.signup_at ? (d.signup_at | date:'EEEE, d MMMM y, h:mm a') : 'unknown' }}<span *ngIf="d.signup_at"> · {{ ago(d.signup_at) }}</span></div></div>
        <button type="button" class="x" aria-label="Close" (click)="close()">&times;</button>
      </div>
      <div class="empty" *ngIf="dLoading">Loading details…</div>
      <div class="err" *ngIf="dError">{{ dError }}</div>

      <ng-container *ngIf="d">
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

        <h3>Activity</h3>
        <div class="grid">
          <div class="stat" *ngFor="let s of statCards()"><div class="v">{{ s.v }}</div><div class="l">{{ s.l }}</div></div>
        </div>

        <h3>Subscription</h3>
        <div class="card" *ngIf="subRows().length; else noSub">
          <div class="kv" *ngFor="let kv of subRows()"><span>{{ kv[0] }}</span><b>{{ kv[1] }}</b></div>
        </div>
        <ng-template #noSub><div class="muted">No subscription record found (or it is stored under a different table name).</div></ng-template>

        <h3>Church details</h3>
        <div class="card">
          <div class="kv" *ngFor="let kv of churchRows()"><span>{{ kv[0] }}</span><b>{{ kv[1] }}</b></div>
        </div>
      </ng-container>
    </aside>
  </div>
  `,
  styles: [`
    .ac{padding:20px;max-width:1200px;margin:0 auto;box-sizing:border-box}
    h1{font-size:22px;margin:0 0 4px;color:#111827} .sub{color:#6b7280;font-size:14px;margin:0 0 16px}
    .bar{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:14px}
    .bar input{flex:1;min-width:200px;max-width:420px;border:1px solid #d1d5db;border-radius:10px;padding:10px 12px;font:inherit;box-sizing:border-box}
    .muted{color:#6b7280;font-size:12.5px} .empty{padding:28px;text-align:center;color:#6b7280}
    .err{background:#fee2e2;color:#991b1b;padding:9px 12px;border-radius:8px;margin:8px 0;font-size:14px}
    .tablewrap{background:#fff;border:1px solid #e5e7eb;border-radius:14px;overflow:hidden}
    table.list{width:100%;border-collapse:collapse}
    .list th{background:#f9fafb;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:.04em;text-align:left;padding:10px 14px}
    .list td{padding:12px 14px;border-top:1px solid #f1f5f9;font-size:14px;vertical-align:top}
    .list tbody tr{cursor:pointer} .list tbody tr:hover,.list tbody tr:focus{background:#faf5ff;outline:none}
    .n{text-align:right} .em{display:block;overflow-wrap:anywhere}
    .new{margin-left:8px;background:#d1fae5;color:#065f46;font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px}
    .more{text-align:center;margin:14px 0}
    .b{background:#5b2bb5;color:#fff;border:0;border-radius:8px;padding:9px 16px;font-weight:600;cursor:pointer;font-size:14px}
    .b.sec{background:#fff;color:#374151;border:1px solid #d1d5db} .b:disabled{opacity:.5}
    .shade{position:fixed;inset:0;background:rgba(17,24,39,.45);z-index:900}
    .panel{position:fixed;top:0;right:0;bottom:0;width:min(560px,100%);background:#f9fafb;z-index:901;overflow-y:auto;padding:18px 18px 40px;box-sizing:border-box;box-shadow:-8px 0 30px rgba(0,0,0,.15)}
    .phead{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}
    .phead h2{margin:0 0 4px;font-size:20px;word-break:break-word}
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
    @media(max-width:700px){
      .ac{padding:14px}
      .list thead{display:none}
      .list,.list tbody,.list tr,.list td{display:block;width:100%;box-sizing:border-box}
      .tablewrap{background:transparent;border:0}
      .list tbody tr{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:10px 14px;margin-bottom:10px}
      .list td{border:0;padding:4px 0;display:flex;justify-content:space-between;gap:12px;text-align:right}
      .list td:before{content:attr(data-label);color:#6b7280;font-size:12px;font-weight:600;text-align:left;flex:0 0 32%}
      .list td .cell{min-width:0;flex:1 1 auto;display:block;text-align:right;overflow-wrap:anywhere;word-break:break-word}
      .list td .em{display:block}
      .list td{min-width:0}
      .list td[data-label="Church"]{font-size:16px;text-align:left;display:block;padding-bottom:6px} .list td[data-label="Church"]:before{display:none}
    }
  `],
})
export class AllChurchesComponent implements OnInit {
  rows: ChurchRow[] = []; total: number | null = null;
  loading = false; error = ''; search = '';
  private readonly pageSize = 50; private timer: any;

  sel: ChurchRow | null = null; d: ChurchDetails | null = null; dLoading = false; dError = '';

  constructor(private supabase: SupabaseService) {}
  ngOnInit(): void { this.load(true); }

  onSearch(): void { clearTimeout(this.timer); this.timer = setTimeout(() => this.load(true), 300); }

  async load(reset: boolean): Promise<void> {
    if (this.loading) return;
    this.loading = true; this.error = '';
    try {
      const offset = reset ? 0 : this.rows.length;
      const { data, error } = await this.supabase.client.rpc('admin_list_churches', {
        p_search: this.search.trim() || null, p_limit: this.pageSize, p_offset: offset,
      });
      if (error) throw new Error(error.message);
      const res = data as { total: number; rows: ChurchRow[] };
      this.rows = reset ? res.rows : [...this.rows, ...res.rows];
      this.total = res.total;
    } catch (e: any) { this.error = e?.message || 'Could not load churches.'; }
    this.loading = false;
  }

  async open(r: ChurchRow): Promise<void> {
    this.sel = r; this.d = null; this.dError = ''; this.dLoading = true;
    try {
      const { data, error } = await this.supabase.client.rpc('admin_get_church_details', { p_church: r.id });
      if (error) throw new Error(error.message);
      this.d = data as ChurchDetails;
    } catch (e: any) { this.dError = e?.message || 'Could not load details.'; }
    this.dLoading = false;
  }
  close(): void { this.sel = null; this.d = null; }

  isNew(r: ChurchRow): boolean { return !!r.signup_at && Date.now() - new Date(r.signup_at).getTime() < 7 * 86400000; }

  ago(iso: string): string {
    const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    if (days < 1) return 'today'; if (days === 1) return 'yesterday';
    if (days < 60) return days + ' days ago'; return Math.floor(days / 30) + ' months ago';
  }
  roleLabel(r: string): string { return (r || '').replace(/_/g, ' '); }
  wa(phone: string): string {
    let n = String(phone).replace(/[^\d+]/g, '').replace(/^\+/, '');
    if (n.startsWith('0')) n = '233' + n.slice(1);               // Ghana local format
    return 'https://wa.me/' + n;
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
}