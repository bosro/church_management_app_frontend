// src/app/features/public/treasurer-entry/member-payment-history.ts
// STANDALONE piece for the recording link (Service Entry). Shows a member's PAST payments the moment you pick them,
// so when someone says "I already paid" you can check: date, what for, amount, who recorded it, receipt number,
// and (if they are in Welfare) how far they are paid up.
// Use:  <app-member-payment-history [memberId]="member.id" [currency]="boot?.currency || 'GHS'"></app-member-payment-history>
import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TreasurerPublicService } from './treasurer-public.service';

interface Pay { date: string | null; category: string; amount: number; status: string; method: string | null; receipt: string | null; recorder: string | null; reference: string | null; recorded_at: string | null; }
interface Hist { found: boolean; member?: string; total_paid?: number; count?: number; payments?: Pay[]; welfare?: { standing?: string; paid_through?: string | null; amount_owed?: number; months_covered?: number; months_expected?: number; monthly_amount?: number; last_payment_date?: string | null; credit?: number } | null; }

@Component({
  selector: 'app-member-payment-history',
  standalone: true,
  imports: [CommonModule],
  template: `
  <div class="mph" *ngIf="memberId">
    <div class="load" *ngIf="loading">Checking past payments…</div>
    <div class="err" *ngIf="error">{{ error }} <button type="button" class="lnk" (click)="load()">Try again</button></div>

    <ng-container *ngIf="h && h.found && !loading">
      <div class="sum">
        <div><b>{{ h.count || 0 }}</b> payment{{ h.count === 1 ? '' : 's' }} on record<span *ngIf="last"> · last paid <b>{{ last.date ? (last.date | date:'d MMM y') : 'earlier' }}</b> ({{ last.category }}, {{ money(last.amount) }})</span></div>
        <div class="none" *ngIf="!h.count">No payments recorded for {{ h.member }} yet.</div>
      </div>

      <div class="wel" *ngIf="h.welfare as w" [ngClass]="w.standing || ''">
        <b>Welfare:</b>
        <span *ngIf="w.standing === 'up_to_date'">paid up to date</span>
        <span *ngIf="w.standing === 'ahead'">paid ahead</span>
        <span *ngIf="w.standing === 'behind'">behind</span>
        <span *ngIf="w.standing === 'not_paying'">has not paid yet</span>
        <span *ngIf="w.standing && !['up_to_date','ahead','behind','not_paying'].includes(w.standing)">{{ w.standing }}</span>
        <span *ngIf="w.paid_through"> · paid through <b>{{ w.paid_through | date:'MMMM y' }}</b></span>
        <span *ngIf="w.amount_owed"> · owes {{ money(w.amount_owed) }}</span>
      </div>

      <button type="button" class="tog" *ngIf="h.count" (click)="open = !open">{{ open ? 'Hide past payments' : 'See past payments (' + (h.payments?.length || 0) + ')' }}</button>
      <div class="list" *ngIf="open">
        <div class="row" *ngFor="let p of h.payments" [class.bad]="p.status && p.status !== 'completed'">
          <div class="l"><b>{{ p.category }}</b> <span class="st" *ngIf="p.status && p.status !== 'completed'">{{ p.status }}</span>
            <small>{{ p.date ? (p.date | date:'EEE d MMM y') : (p.recorded_at | date:'d MMM y') }}<span *ngIf="p.method"> · {{ p.method }}</span><span *ngIf="p.receipt"> · receipt {{ p.receipt }}</span><span *ngIf="p.recorder"> · by {{ p.recorder }}</span></small></div>
          <div class="r">{{ money(p.amount) }}</div>
        </div>
        <small class="note" *ngIf="(h.count || 0) > (h.payments?.length || 0)">Showing the newest {{ h.payments?.length }}.</small>
      </div>
    </ng-container>
    <div class="none" *ngIf="h && !h.found && !loading">Could not find this member's record.</div>
  </div>
  `,
  styles: [`
    .mph{margin:10px 0;border:1px solid #e5e7eb;border-radius:12px;background:#f9fafb;padding:10px 12px;font-size:14px;color:#1f2937}
    .load,.none,.note{color:#6b7280;font-size:13px} .err{background:#fee2e2;color:#991b1b;border-radius:8px;padding:8px 10px;font-size:13px}
    .lnk{background:none;border:0;color:#5b2bb5;font-weight:700;cursor:pointer;text-decoration:underline}
    .sum{line-height:1.5}
    .wel{margin-top:8px;border-radius:8px;padding:7px 10px;background:#e5e7eb;font-size:13.5px}
    .wel.up_to_date,.wel.ahead{background:#d1fae5;color:#065f46} .wel.behind{background:#fef3c7;color:#92400e} .wel.not_paying{background:#fee2e2;color:#991b1b}
    .tog{margin-top:8px;border:1px solid #d1d5db;background:#fff;border-radius:8px;padding:8px 12px;font-weight:600;font-size:13.5px;cursor:pointer;width:100%}
    .list{margin-top:8px;max-height:320px;overflow-y:auto}
    .row{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid #eef0f3} .row small{display:block;color:#6b7280;font-size:12.5px;margin-top:2px}
    .row .r{font-weight:700;white-space:nowrap} .row.bad{opacity:.6} .st{background:#fee2e2;color:#991b1b;border-radius:999px;font-size:11px;padding:1px 7px;margin-left:6px}
  `],
})
export class MemberPaymentHistory implements OnChanges {
  @Input() memberId: string | null = null;
  @Input() currency = 'GHS';
  h: Hist | null = null; loading = false; error = ''; open = false;
  private seq = 0;

  constructor(private svc: TreasurerPublicService) {}

  ngOnChanges(c: SimpleChanges): void { if (c['memberId']) { this.h = null; this.open = false; if (this.memberId) this.load(); } }

  get last(): Pay | null { return this.h?.payments?.find((p) => !p.status || p.status === 'completed') || this.h?.payments?.[0] || null; }
  money(n: number | null | undefined): string { return (this.currency === 'GHS' ? 'GH₵' : this.currency + ' ') + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 }); }

  async load(): Promise<void> {
    if (!this.memberId) return;
    const mine = ++this.seq; this.loading = true; this.error = '';
    try {
      const r = await this.svc.memberHistory(this.memberId);
      if (mine === this.seq) this.h = r;
    } catch (e: any) {
      if (mine === this.seq && e?.message !== 'SESSION_EXPIRED') this.error = 'Could not check past payments.';
    }
    if (mine === this.seq) this.loading = false;
  }
}
