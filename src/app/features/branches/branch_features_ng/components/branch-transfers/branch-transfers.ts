// src/app/features/branches/components/branch-transfers/branch-transfers.ts   (STANDALONE)
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { BranchOpsService, MemberTransfer } from '../../services/branch-ops.service';
import { BRANCH_OPS_CSS } from '../../branch-ops.styles';
import { PageShellComponent } from '../../../../../shared/page-shell/page-shell';

@Component({
  selector: 'app-branch-transfers',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PageShellComponent],
  styles: [BRANCH_OPS_CSS],
  template: `
  <app-page-shell>
  <div class="bo">
    <a class="bo-back" routerLink="/main/branches"><span aria-hidden="true">&larr;</span> Back to branches</a>
    <h1>Member transfers</h1>
    <p class="sub">Every move between branches, with who did it and why. To transfer someone, open their branch and use the Transfer button on their row.</p>
    <div class="bo-tabs">
      <a routerLink="/main/branches">All branches</a>
      <a routerLink="/main/branches/compare">Comparison</a>
      <a routerLink="/main/branches/remittance">Remittance</a>
      <a routerLink="/main/branches/reports">Pastor reports</a>
      <a routerLink="/main/branches/transfers" class="on">Transfers</a>
    </div>
    <div class="bo-bar"><input type="search" [(ngModel)]="q" placeholder="Search member or branch…" style="min-width:240px"></div>
    <div class="err" *ngIf="error">{{ error }}</div>
    <div class="bo-card">
      <div class="empty" *ngIf="loading">Loading…</div>
      <div class="empty" *ngIf="!loading && !filtered.length">No transfers yet.</div>
      <table class="stack" *ngIf="filtered.length">
        <thead><tr><th>Date</th><th>Member</th><th>From</th><th>To</th><th>Reason</th><th>By</th></tr></thead>
        <tbody>
          <tr *ngFor="let t of filtered">
            <td data-label="Date">{{ t.transferred_at | date:'MMM d, y, h:mm a' }}</td>
            <td data-label="Member"><b>{{ t.member_name }}</b></td>
            <td data-label="From">{{ t.from_branch_name || 'Headquarters' }}</td>
            <td data-label="To">{{ t.to_branch_name || 'Headquarters' }}</td>
            <td data-label="Reason">{{ t.reason || '—' }}</td>
            <td data-label="By">{{ t.transferred_by_name || '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div></app-page-shell>
  `,
})
export class BranchTransfers implements OnInit {
  rows: MemberTransfer[] = [];
  q = '';
  loading = false;
  error = '';
  constructor(private ops: BranchOpsService) {}

  async ngOnInit(): Promise<void> {
    this.loading = true;
    try { this.rows = await this.ops.listTransfers(); }
    catch (e: any) { this.error = e?.message || 'Could not load transfers'; }
    this.loading = false;
  }

  get filtered(): MemberTransfer[] {
    const q = this.q.trim().toLowerCase();
    if (!q) return this.rows;
    return this.rows.filter((t) => [t.member_name, t.from_branch_name, t.to_branch_name, t.reason].some((x) => (x || '').toLowerCase().includes(q)));
  }
}
