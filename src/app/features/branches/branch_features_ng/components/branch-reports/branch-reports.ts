// src/app/features/branches/components/branch-reports/branch-reports.ts   (STANDALONE)
// Branch pastors/staff see a form for THEIR branch; church admins see who has / has not submitted.
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { BranchOpsService, BranchReport, ReportOverviewRow } from '../../services/branch-ops.service';
import { AuthService } from '../../../../../core/services/auth';
import { PageShellComponent } from '../../../../../shared/page-shell/page-shell';
import { BRANCH_OPS_CSS } from '../../branch-ops.styles';


@Component({
  selector: 'app-branch-reports',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PageShellComponent],
  styles: [BRANCH_OPS_CSS],
  template: `
  <app-page-shell>
  <div class="bo">
    <a class="bo-back" routerLink="/main/branches"><span aria-hidden="true">&larr;</span> Back to branches</a>
    <h1>{{ isHq ? 'Branch pastor reports' : 'My monthly report' }}</h1>
    <p class="sub">{{ isHq ? 'See which branches have sent their monthly report.' : 'Tell headquarters how the month went. You can edit it until you are happy with it.' }}</p>
    <div class="bo-tabs" *ngIf="isHq">
      <a routerLink="/main/branches">All branches</a>
      <a routerLink="/main/branches/compare">Comparison</a>
      <a routerLink="/main/branches/remittance">Remittance</a>
      <a routerLink="/main/branches/reports" class="on">Pastor reports</a>
      <a routerLink="/main/branches/transfers">Transfers</a>
    </div>

    <div class="bo-bar">
      <label>Month <input type="month" [(ngModel)]="ym" (ngModelChange)="load()"></label>
    </div>
    <div class="err" *ngIf="error">{{ error }}</div>
    <div class="okmsg" *ngIf="ok">{{ ok }}</div>

    <!-- HQ overview -->
    <ng-container *ngIf="isHq">
      <p><span class="chip ok">{{ submittedCount }} submitted</span> <span class="chip bad" *ngIf="missing.length">{{ missing.length }} missing</span>
        <button class="bo-btn sm sec" style="margin-left:8px" *ngIf="missing.length" (click)="copyReminder()">Copy reminder message</button></p>
      <div class="empty" *ngIf="loading">Loading…</div>
      <div class="bo-grid">
        <div class="bo-tile" *ngFor="let r of overview">
          <div style="display:flex;justify-content:space-between;gap:8px">
            <b>{{ r.branch_name }}</b>
            <span class="chip" [ngClass]="r.submitted ? 'ok' : 'bad'">{{ r.submitted ? 'Submitted' : 'Missing' }}</span>
          </div>
          <div class="muted">{{ r.pastor_name || 'No pastor assigned' }}<span *ngIf="r.pastor_phone"> · {{ r.pastor_phone }}</span></div>
          <ng-container *ngIf="r.submitted">
            <div style="margin-top:8px;font-size:14px">
              Avg attendance <b>{{ r.attendance_avg ?? '–' }}</b> · Converts <b>{{ r.new_converts }}</b> · Baptisms <b>{{ r.baptisms }}</b> · New members <b>{{ r.new_members }}</b>
            </div>
            <div style="margin-top:6px;font-size:13px" *ngIf="r.challenges"><b>Challenges:</b> {{ r.challenges }}</div>
            <div style="margin-top:6px;font-size:13px" *ngIf="r.prayer_points"><b>Prayer points:</b> {{ r.prayer_points }}</div>
            <div class="muted" style="margin-top:6px">Sent {{ r.submitted_at | date:'MMM d, h:mm a' }}</div>
          </ng-container>
        </div>
      </div>
    </ng-container>

    <!-- Pastor form -->
    <ng-container *ngIf="!isHq">
      <div class="bo-card" style="padding:16px">
        <div class="bo-form">
          <div><label>Average Sunday attendance</label><input type="number" min="0" [(ngModel)]="f.attendance_avg"></div>
          <div><label>New converts</label><input type="number" min="0" [(ngModel)]="f.new_converts"></div>
          <div><label>Baptisms</label><input type="number" min="0" [(ngModel)]="f.baptisms"></div>
          <div><label>New members joined</label><input type="number" min="0" [(ngModel)]="f.new_members"></div>
        </div>
        <label style="display:block;margin:14px 0 4px;font-weight:600;font-size:13px">Challenges</label>
        <textarea [(ngModel)]="f.challenges" placeholder="What was hard this month?"></textarea>
        <label style="display:block;margin:10px 0 4px;font-weight:600;font-size:13px">Prayer points</label>
        <textarea [(ngModel)]="f.prayer_points" placeholder="What should headquarters pray about?"></textarea>
        <div style="margin-top:14px"><button class="bo-btn" (click)="submit()" [disabled]="busy">{{ busy ? 'Sending…' : (existing ? 'Update report' : 'Submit report') }}</button>
          <span class="muted" style="margin-left:10px" *ngIf="existing">Last sent {{ existing.submitted_at | date:'MMM d, h:mm a' }}</span></div>
      </div>
      <h3 style="margin:20px 0 8px">Past reports</h3>
      <div class="bo-card"><table>
        <thead><tr><th>Month</th><th class="num">Attendance</th><th class="num">Converts</th><th class="num">Baptisms</th><th class="num">New members</th></tr></thead>
        <tbody>
          <tr *ngFor="let r of history"><td>{{ r.period | date:'MMMM y' }}</td><td class="num">{{ r.attendance_avg ?? '–' }}</td><td class="num">{{ r.new_converts }}</td><td class="num">{{ r.baptisms }}</td><td class="num">{{ r.new_members }}</td></tr>
          <tr *ngIf="!history.length"><td colspan="5" class="empty">No reports yet.</td></tr>
        </tbody></table></div>
    </ng-container>
  </div></app-page-shell>
  `,
})
export class BranchReports implements OnInit {
  isHq = false;
  ym = '';
  overview: ReportOverviewRow[] = [];
  history: BranchReport[] = [];
  existing: BranchReport | null = null;
  f = { attendance_avg: null as number | null, new_converts: 0, baptisms: 0, new_members: 0, challenges: '', prayer_points: '' };
  loading = false; busy = false; error = ''; ok = '';

  constructor(private ops: BranchOpsService, private auth: AuthService) {}

  ngOnInit(): void {
    // a branch-scoped user (pastor with a branch) gets the form; admins get the overview
    this.isHq = !(this.auth.getBranchId() && this.auth.getCurrentUserRole() !== 'church_admin' && this.auth.getCurrentUserRole() !== 'super_admin');
    this.ym = this.ops.thisMonthYm();
    this.load();
  }

  get submittedCount(): number { return this.overview.filter((r) => r.submitted).length; }
  get missing(): ReportOverviewRow[] { return this.overview.filter((r) => !r.submitted); }

  async load(): Promise<void> {
    if (!this.ym) return;
    this.loading = true; this.error = '';
    try {
      if (this.isHq) {
        this.overview = await this.ops.reportOverview(this.ops.monthStart(this.ym));
      } else {
        this.history = await this.ops.myReports();
        this.existing = this.history.find((r) => r.period.slice(0, 7) === this.ym) || null;
        this.f = {
          attendance_avg: this.existing?.attendance_avg ?? null, new_converts: this.existing?.new_converts ?? 0,
          baptisms: this.existing?.baptisms ?? 0, new_members: this.existing?.new_members ?? 0,
          challenges: this.existing?.challenges ?? '', prayer_points: this.existing?.prayer_points ?? '',
        };
      }
    } catch (e: any) { this.error = e?.message || 'Could not load'; }
    this.loading = false;
  }

  async submit(): Promise<void> {
    this.busy = true; this.error = '';
    try {
      await this.ops.submitReport({
        period: this.ops.monthStart(this.ym),
        attendance_avg: this.f.attendance_avg === null || (this.f.attendance_avg as any) === '' ? null : Number(this.f.attendance_avg),
        new_converts: Number(this.f.new_converts) || 0, baptisms: Number(this.f.baptisms) || 0, new_members: Number(this.f.new_members) || 0,
        challenges: this.f.challenges, prayer_points: this.f.prayer_points,
      });
      this.ok = 'Report sent to headquarters.'; setTimeout(() => (this.ok = ''), 4000);
      await this.load();
    } catch (e: any) { this.error = e?.message || 'Could not send the report'; }
    this.busy = false;
  }

  async copyReminder(): Promise<void> {
    const names = this.missing.map((r) => `${r.branch_name}${r.pastor_name ? ' (' + r.pastor_name + ')' : ''}`).join(', ');
    const text = `Reminder: please submit your monthly branch report for ${this.ym} in Churchman (Branches → Pastor reports). Still missing: ${names}.`;
    try { await navigator.clipboard.writeText(text); this.ok = 'Reminder copied — paste it into WhatsApp or a message.'; }
    catch { this.ok = text; }
    setTimeout(() => (this.ok = ''), 6000);
  }
}
