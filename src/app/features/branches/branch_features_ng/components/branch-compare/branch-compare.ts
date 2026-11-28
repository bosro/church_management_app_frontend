// src/app/features/branches/components/branch-compare/branch-compare.ts   (STANDALONE – import it in BranchesModule, do NOT declare it)
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { BranchOpsService, BranchCompareRow } from '../../services/branch-ops.service';
import { BRANCH_OPS_CSS } from '../../branch-ops.styles';
import { PageShellComponent } from '../../../../../shared/page-shell/page-shell';

type SortKey = 'branch_name' | 'members' | 'new_members' | 'giving_total' | 'participation' | 'avg_attendance';

@Component({
  selector: 'app-branch-compare',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PageShellComponent],
  styles: [BRANCH_OPS_CSS],
  template: `
  <app-page-shell>
  <div class="bo">
    <a class="bo-back" routerLink="/main/branches"><span aria-hidden="true">&larr;</span> Back to branches</a>
    <h1>Branch comparison</h1>
    <p class="sub">How every branch is doing, side by side.</p>
    <div class="bo-tabs">
      <a routerLink="/main/branches">All branches</a>
      <a routerLink="/main/branches/compare" class="on">Comparison</a>
      <a routerLink="/main/branches/remittance">Remittance</a>
      <a routerLink="/main/branches/reports">Pastor reports</a>
      <a routerLink="/main/branches/transfers">Transfers</a>
    </div>

    <div class="bo-bar">
      <select [(ngModel)]="preset" (ngModelChange)="applyPreset()">
        <option value="this_month">This month</option>
        <option value="last_month">Last month</option>
        <option value="last_3">Last 3 months</option>
        <option value="this_year">This year</option>
        <option value="custom">Custom range</option>
      </select>
      <ng-container *ngIf="preset === 'custom'">
        <input type="date" [(ngModel)]="start" /> to <input type="date" [(ngModel)]="end" />
        <button class="bo-btn sec" (click)="load()">Apply</button>
      </ng-container>
      <button class="bo-btn sec" (click)="exportCsv()" [disabled]="!rows.length">Export CSV</button>
      <span class="muted">{{ start }} → {{ end }}</span>
    </div>

    <div class="err" *ngIf="error">{{ error }}</div>
    <div class="bo-card">
      <div class="empty" *ngIf="loading">Loading…</div>
      <div class="empty" *ngIf="!loading && !rows.length && !error">No branches yet.</div>
      <table class="stack" *ngIf="!loading && rows.length">
        <thead><tr>
          <th>#</th>
          <th class="sortable" (click)="sortBy('branch_name')">Branch</th>
          <th class="num sortable" (click)="sortBy('members')">Members</th>
          <th class="num sortable" (click)="sortBy('new_members')">New members</th>
          <th class="num sortable" (click)="sortBy('giving_total')">Giving</th>
          <th class="num sortable" (click)="sortBy('participation')">Givers</th>
          <th class="num sortable" (click)="sortBy('avg_attendance')">Avg attendance</th>
          <th class="num">SMS used</th>
        </tr></thead>
        <tbody>
          <tr *ngFor="let r of sorted; let i = index">
            <td data-label="#">{{ i + 1 }}</td>
            <td data-label="Branch"><a [routerLink]="['/main/branches', r.branch_id]"><b>{{ r.branch_name }}</b></a>
              <span class="chip grey" *ngIf="!r.is_active" style="margin-left:6px">inactive</span>
              <div class="muted">{{ r.pastor_name || 'No pastor' }}<span *ngIf="r.city"> · {{ r.city }}</span></div></td>
            <td data-label="Members" class="num">{{ r.members }}</td>
            <td data-label="New members" class="num">{{ r.new_members }}
              <div class="muted" [class.up]="r.new_members > r.prev_new_members" [class.down]="r.new_members < r.prev_new_members">
                {{ delta(r.new_members, r.prev_new_members) }}</div></td>
            <td data-label="Giving" class="num">GHS {{ r.giving_total | number:'1.0-0' }}
              <div class="muted">{{ r.giving_count }} payments</div></td>
            <td data-label="Givers" class="num">{{ r.givers }}
              <div class="muted">{{ participation(r) | number:'1.0-0' }}% of members</div></td>
            <td data-label="Avg attendance" class="num">{{ r.avg_attendance | number:'1.0-0' }}
              <div class="muted">{{ r.services }} service{{ r.services === 1 ? '' : 's' }}</div></td>
            <td data-label="SMS used" class="num">{{ r.sms_used }}<span *ngIf="r.sms_limit !== null"> / {{ r.sms_limit }}</span>
              <div class="muted" *ngIf="r.sms_limit === null">no limit</div></td>
          </tr>
        </tbody>
        <tfoot><tr>
          <td data-label="#"></td><td data-label="Branch">Total</td>
          <td data-label="Members" class="num">{{ total('members') }}</td>
          <td data-label="New members" class="num">{{ total('new_members') }}</td>
          <td data-label="Giving" class="num">GHS {{ total('giving_total') | number:'1.0-0' }}</td>
          <td data-label="Givers" class="num">{{ total('givers') }}</td>
          <td data-label="Avg attendance" class="num">{{ total('attendance_total') }} <span class="muted">total</span></td>
          <td data-label="SMS used" class="num">{{ total('sms_used') }}</td>
        </tr></tfoot>
      </table>
    </div>
    <p class="muted" style="margin-top:10px">Growth arrows compare new members with the previous period of the same length. Set SMS limits and remittance rates under <a routerLink="/main/branches/remittance">Remittance</a>.</p>
  </div></app-page-shell>
  `,
})
export class BranchCompare implements OnInit {
  rows: BranchCompareRow[] = [];
  loading = false;
  error = '';
  preset: 'this_month' | 'last_month' | 'last_3' | 'this_year' | 'custom' = 'this_month';
  start = '';
  end = '';
  sortKey: SortKey = 'giving_total';
  sortDesc = true;

  constructor(private ops: BranchOpsService) {}

  ngOnInit(): void { this.applyPreset(); }

  applyPreset(): void {
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth();
    if (this.preset === 'custom') return;
    let s: Date, e: Date;
    if (this.preset === 'this_month') { s = new Date(y, m, 1); e = now; }
    else if (this.preset === 'last_month') { s = new Date(y, m - 1, 1); e = new Date(y, m, 0); }
    else if (this.preset === 'last_3') { s = new Date(y, m - 2, 1); e = now; }
    else { s = new Date(y, 0, 1); e = now; }
    this.start = this.ops.ymd(s);
    this.end = this.ops.ymd(e);
    this.load();
  }

  async load(): Promise<void> {
    if (!this.start || !this.end) return;
    this.loading = true; this.error = '';
    try { this.rows = await this.ops.comparison(this.start, this.end); }
    catch (e: any) { this.error = e?.message || 'Could not load the comparison'; this.rows = []; }
    this.loading = false;
  }

  participation(r: BranchCompareRow): number { return r.members > 0 ? (r.givers / r.members) * 100 : 0; }

  delta(cur: number, prev: number): string {
    if (prev === 0) return cur > 0 ? '▲ new' : '–';
    const pct = Math.round(((cur - prev) / prev) * 100);
    return (pct > 0 ? '▲ +' : pct < 0 ? '▼ ' : '– ') + pct + '%';
  }

  get sorted(): BranchCompareRow[] {
    const k = this.sortKey;
    const val = (r: BranchCompareRow): any => k === 'participation' ? this.participation(r) : (r as any)[k];
    return [...this.rows].sort((a, b) => {
      const x = val(a), y = val(b);
      const c = typeof x === 'string' ? x.localeCompare(y) : x - y;
      return this.sortDesc ? -c : c;
    });
  }

  sortBy(k: SortKey): void {
    if (this.sortKey === k) this.sortDesc = !this.sortDesc;
    else { this.sortKey = k; this.sortDesc = k !== 'branch_name'; }
  }

  total(k: keyof BranchCompareRow): number { return this.rows.reduce((s, r) => s + (Number(r[k]) || 0), 0); }

  exportCsv(): void {
    const head = ['Branch', 'Pastor', 'Members', 'New members', 'Giving (GHS)', 'Payments', 'Givers', 'Giving participation %', 'Services', 'Avg attendance', 'SMS used'];
    const lines = this.sorted.map((r) => [r.branch_name, r.pastor_name || '', r.members, r.new_members, r.giving_total, r.giving_count, r.givers,
      Math.round(this.participation(r)), r.services, r.avg_attendance, r.sms_used]);
    const csv = [head, ...lines].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = `branch_comparison_${this.start}_to_${this.end}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
}
