// src/app/features/branches/components/branch-remittance/branch-remittance.ts   (STANDALONE)
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { BranchOpsService, RemittanceRow, BranchSettings } from '../../services/branch-ops.service';
import { BRANCH_OPS_CSS } from '../../branch-ops.styles';
import { PageShellComponent } from '../../../../../shared/page-shell/page-shell';

@Component({
  selector: 'app-branch-remittance',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PageShellComponent],
  styles: [BRANCH_OPS_CSS],
  template: `
  <app-page-shell>
  <div class="bo">
    <a class="bo-back" routerLink="/main/branches"><span aria-hidden="true">&larr;</span> Back to branches</a>
    <h1>Branch remittance to HQ</h1>
    <p class="sub">Each branch sends a set percentage of its giving to headquarters. Pick the month, see what is due, and record what has been sent.</p>
    <div class="bo-tabs">
      <a routerLink="/main/branches">All branches</a>
      <a routerLink="/main/branches/compare">Comparison</a>
      <a routerLink="/main/branches/remittance" class="on">Remittance</a>
      <a routerLink="/main/branches/reports">Pastor reports</a>
      <a routerLink="/main/branches/transfers">Transfers</a>
    </div>

    <div class="bo-bar">
      <label>Month <input type="month" [(ngModel)]="ym" (ngModelChange)="load()"></label>
      <button class="bo-btn sec" (click)="exportCsv()" [disabled]="!rows.length">Export CSV</button>
    </div>
    <div class="err" *ngIf="error">{{ error }}</div>
    <div class="okmsg" *ngIf="ok">{{ ok }}</div>

    <div class="bo-card">
      <div class="empty" *ngIf="loading">Loading…</div>
      <div class="empty" *ngIf="!loading && !rows.length && !error">No active branches.</div>
      <table class="stack" *ngIf="!loading && rows.length">
        <thead><tr>
          <th>Branch</th><th class="num">Rate</th><th class="num">Giving counted</th>
          <th class="num">Due to HQ</th><th class="num">Remitted</th><th class="num">Balance</th><th>Status</th><th></th>
        </tr></thead>
        <tbody>
          <tr *ngFor="let r of rows">
            <td data-label="Branch"><b>{{ r.branch_name }}</b><div class="muted">{{ r.basis === 'tithes' ? 'Tithes only' : 'All giving' }}</div></td>
            <td data-label="Rate" class="num">{{ r.percent }}%</td>
            <td data-label="Giving counted" class="num">GHS {{ r.base_amount | number:'1.2-2' }}</td>
            <td data-label="Due to HQ" class="num">GHS {{ r.amount_due | number:'1.2-2' }}</td>
            <td data-label="Remitted" class="num">GHS {{ r.amount_paid | number:'1.2-2' }}
              <div class="muted" *ngIf="r.reference">Ref {{ r.reference }}</div></td>
            <td data-label="Balance" class="num"><b [class.down]="r.balance > 0">GHS {{ r.balance | number:'1.2-2' }}</b></td>
            <td data-label="Status"><span class="chip" [ngClass]="chip(r.status)">{{ label(r.status) }}</span></td>
            <td data-label="Actions" style="white-space:nowrap">
              <button class="bo-btn sm" *ngIf="r.balance > 0" (click)="openPay(r)">Record payment</button>
              <button class="bo-btn sm sec" (click)="openSettings(r)">Settings</button>
            </td>
          </tr>
        </tbody>
        <tfoot><tr>
          <td data-label="Branch">Total</td><td data-label="Rate"></td>
          <td data-label="Giving counted" class="num">GHS {{ sum('base_amount') | number:'1.2-2' }}</td>
          <td data-label="Due to HQ" class="num">GHS {{ sum('amount_due') | number:'1.2-2' }}</td>
          <td data-label="Remitted" class="num">GHS {{ sum('amount_paid') | number:'1.2-2' }}</td>
          <td data-label="Balance" class="num">GHS {{ sum('balance') | number:'1.2-2' }}</td><td data-label="Status"></td><td data-label="Actions"></td>
        </tr></tfoot>
      </table>
    </div>
    <p class="muted" style="margin-top:10px">The amount due is calculated from completed giving recorded for that branch in the month. Rates start at 0% until you set them under Settings.</p>
  </div>

  <!-- record payment -->
  <div class="bo-modal" *ngIf="payRow" (click)="payRow = null">
    <div class="box" (click)="$event.stopPropagation()">
      <h3>Record payment from {{ payRow.branch_name }}</h3>
      <div class="muted">Balance for {{ ym }}: GHS {{ payRow.balance | number:'1.2-2' }}</div>
      <label>Amount received (GHS)</label>
      <input type="number" min="0.01" step="0.01" [(ngModel)]="payAmount">
      <label>Reference (MoMo / bank / cheque no.)</label>
      <input type="text" [(ngModel)]="payRef">
      <label>Notes</label>
      <textarea [(ngModel)]="payNotes"></textarea>
      <div class="err" *ngIf="modalError" style="margin-top:10px">{{ modalError }}</div>
      <div class="row">
        <button class="bo-btn sec" (click)="payRow = null">Cancel</button>
        <button class="bo-btn" (click)="savePay()" [disabled]="busy || !payAmount">{{ busy ? 'Saving…' : 'Save' }}</button>
      </div>
    </div>
  </div>

  <!-- settings -->
  <div class="bo-modal" *ngIf="setRow" (click)="setRow = null">
    <div class="box" (click)="$event.stopPropagation()">
      <h3>{{ setRow.branch_name }} settings</h3>
      <label>Percentage sent to HQ (%)</label>
      <input type="number" min="0" max="100" step="0.5" [(ngModel)]="setPercent">
      <label>What counts</label>
      <select [(ngModel)]="setBasis">
        <option value="all">All giving</option>
        <option value="tithes">Tithes only (categories with "tithe" in the name)</option>
      </select>
      <label>Monthly SMS allowance for this branch</label>
      <input type="number" min="0" [(ngModel)]="setSms" placeholder="empty = no branch limit">
      <div class="muted">Stops this branch from using more than this many SMS a month. It still counts against your church's plan.</div>
      <div class="err" *ngIf="modalError" style="margin-top:10px">{{ modalError }}</div>
      <div class="row">
        <button class="bo-btn sec" (click)="setRow = null">Cancel</button>
        <button class="bo-btn" (click)="saveSettings()" [disabled]="busy">{{ busy ? 'Saving…' : 'Save' }}</button>
      </div>
    </div>
  </div></app-page-shell>
  `,
})
export class BranchRemittance implements OnInit {
  ym = '';
  rows: RemittanceRow[] = [];
  settings: Record<string, BranchSettings> = {};
  loading = false;
  busy = false;
  error = '';
  ok = '';
  modalError = '';

  payRow: RemittanceRow | null = null;
  payAmount: number | null = null;
  payRef = '';
  payNotes = '';

  setRow: RemittanceRow | null = null;
  setPercent = 0;
  setBasis: 'all' | 'tithes' = 'all';
  setSms: number | null = null;

  constructor(private ops: BranchOpsService) {}

  ngOnInit(): void { this.ym = this.ops.thisMonthYm(); this.load(); }

  async load(): Promise<void> {
    if (!this.ym) return;
    this.loading = true; this.error = '';
    try {
      const [rows, sets] = await Promise.all([this.ops.remittanceStatement(this.ops.monthStart(this.ym)), this.ops.branchSettings().catch(() => [])]);
      this.rows = rows;
      this.settings = Object.fromEntries(sets.map((s) => [s.branch_id, s]));
    } catch (e: any) { this.error = e?.message || 'Could not load the statement'; this.rows = []; }
    this.loading = false;
  }

  chip(s: string): string { return s === 'remitted' ? 'ok' : s === 'partial' ? 'warn' : s === 'outstanding' ? 'bad' : 'grey'; }
  label(s: string): string { return ({ remitted: 'Remitted', partial: 'Part paid', outstanding: 'Outstanding', nothing_due: 'Nothing due' } as any)[s] || s; }
  sum(k: 'base_amount' | 'amount_due' | 'amount_paid' | 'balance'): number { return this.rows.reduce((t, r) => t + (r[k] || 0), 0); }

  openPay(r: RemittanceRow): void { this.payRow = r; this.payAmount = r.balance; this.payRef = ''; this.payNotes = ''; this.modalError = ''; }
  async savePay(): Promise<void> {
    if (!this.payRow || !this.payAmount) return;
    this.busy = true; this.modalError = '';
    try {
      await this.ops.recordRemittance(this.payRow.branch_id, this.ops.monthStart(this.ym), Number(this.payAmount), this.payRef, this.payNotes);
      this.payRow = null; this.ok = 'Payment recorded.'; setTimeout(() => (this.ok = ''), 3000);
      await this.load();
    } catch (e: any) { this.modalError = e?.message || 'Could not save'; }
    this.busy = false;
  }

  openSettings(r: RemittanceRow): void {
    const s = this.settings[r.branch_id];
    this.setRow = r; this.setPercent = s?.remit_percent ?? r.percent ?? 0; this.setBasis = (s?.basis as any) || r.basis || 'all';
    this.setSms = s?.sms_monthly_limit ?? null; this.modalError = '';
  }
  async saveSettings(): Promise<void> {
    if (!this.setRow) return;
    this.busy = true; this.modalError = '';
    try {
      const sms = this.setSms === null || (this.setSms as any) === '' ? null : Number(this.setSms);
      await this.ops.setBranchSettings(this.setRow.branch_id, Number(this.setPercent) || 0, this.setBasis, sms);
      this.setRow = null; this.ok = 'Settings saved.'; setTimeout(() => (this.ok = ''), 3000);
      await this.load();
    } catch (e: any) { this.modalError = e?.message || 'Could not save'; }
    this.busy = false;
  }

  exportCsv(): void {
    const head = ['Branch', 'Rate %', 'Basis', 'Giving counted', 'Due', 'Remitted', 'Balance', 'Status', 'Reference'];
    const lines = this.rows.map((r) => [r.branch_name, r.percent, r.basis, r.base_amount, r.amount_due, r.amount_paid, r.balance, this.label(r.status), r.reference || '']);
    const csv = [head, ...lines].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = `branch_remittance_${this.ym}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
}
