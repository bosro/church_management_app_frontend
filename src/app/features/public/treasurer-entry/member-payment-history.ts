// src/app/features/public/treasurer-entry/member-payment-history.ts
// STANDALONE piece for the recording link (Service Entry). Shows a member's PAST payments the moment you pick them,
// so when someone says "I already paid" you can check: date, what for, amount, who recorded it, receipt number,
// and (if they are in Welfare) how far they are paid up.
// Use:  <app-member-payment-history [memberId]="member.id" [currency]="boot?.currency || 'GHS'"></app-member-payment-history>
import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TreasurerPublicService } from './treasurer-public.service';

interface Pay { date: string | null; category: string; amount: number; is_welfare?: boolean; status: string; method: string | null; receipt: string | null; recorder: string | null; reference: string | null; recorded_at: string | null; }
interface Hist { found: boolean; member?: string; total_paid?: number; count?: number; payments?: Pay[]; welfare?: { standing?: string; paid_through?: string | null; amount_owed?: number; months_covered?: number; months_expected?: number; monthly_amount?: number; last_payment_date?: string | null; credit?: number; total_paid?: number; start_month?: string | null; enrol_status?: string } | null; }
interface Mo { label: string; state: 'paid' | 'part' | 'owing'; }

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

      <button type="button" class="wel" *ngIf="h.welfare as w" [ngClass]="w.standing || ''" (click)="wOpen = true">
        <span><b>Welfare:</b>
          <span *ngIf="w.standing === 'up_to_date'"> paid up to date</span>
          <span *ngIf="w.standing === 'ahead'"> paid ahead</span>
          <span *ngIf="w.standing === 'behind'"> behind</span>
          <span *ngIf="w.standing === 'not_paying'"> has not paid yet</span>
          <span *ngIf="w.standing && !['up_to_date','ahead','behind','not_paying'].includes(w.standing)"> {{ w.standing }}</span>
          <span *ngIf="w.amount_owed"> · owes {{ money(w.amount_owed) }}</span></span>
        <span class="more">Details ›</span>
      </button>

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

    <ng-container *ngIf="wOpen && h?.welfare as w">
      <div class="shade" (click)="wOpen = false"></div>
      <div class="modal" role="dialog" aria-modal="true">
        <div class="mh"><div><h3>Welfare: {{ h?.member }}</h3><small>{{ w.start_month ? 'Since ' + (w.start_month | date:'MMMM y') : '' }} · {{ money(w.monthly_amount) }} a month</small></div>
          <button type="button" class="x" (click)="wOpen = false" aria-label="Close">×</button></div>
        <div class="big" [ngClass]="w.standing || ''">
          <span *ngIf="w.standing === 'up_to_date'">Paid up to date</span>
          <span *ngIf="w.standing === 'ahead'">Paid ahead</span>
          <span *ngIf="w.standing === 'behind'">Behind on payments</span>
          <span *ngIf="w.standing === 'not_paying'">Has not paid yet</span>
          <span *ngIf="w.standing && !['up_to_date','ahead','behind','not_paying'].includes(w.standing)">Welfare {{ w.standing }}</span>
        </div>
        <div class="grid">
          <div><small>Paid so far</small><b>{{ money(w.total_paid) }}</b></div>
          <div><small>Months paid</small><b>{{ w.months_covered || 0 }} of {{ w.months_expected || 0 }}</b></div>
          <div><small>Still owing</small><b [class.red]="w.amount_owed">{{ money(w.amount_owed) }}</b></div>
          <div><small>Paid through</small><b>{{ w.paid_through ? (w.paid_through | date:'MMM y') : 'None yet' }}</b></div>
        </div>
        <p class="line" *ngIf="w.amount_owed">{{ h?.member }} owes <b>{{ money(w.amount_owed) }}</b>, which is about {{ owingMonths(w) }} month{{ owingMonths(w) === 1 ? '' : 's' }} of {{ money(w.monthly_amount) }}<span *ngIf="w.credit"> (already counting {{ money(w.credit) }} part-payment towards the next month)</span>.</p>
        <p class="line" *ngIf="!w.amount_owed && w.credit">Fully paid up. {{ money(w.credit) }} is carried towards next month.</p>
        <p class="line" *ngIf="w.last_payment_date">Last welfare payment: <b>{{ w.last_payment_date | date:'EEE d MMM y' }}</b></p>

        <div class="sec" *ngIf="months().length">Month by month</div>
        <div class="months" *ngIf="months().length">
          <span *ngFor="let m of months()" class="mo" [ngClass]="m.state">{{ m.label }}</span>
        </div>
        <small class="note" *ngIf="hiddenMonths()">Showing the latest {{ months().length }} months.</small>

        <div class="sec">Welfare payments</div>
        <div class="row" *ngFor="let p of welfarePays()">
          <div class="l"><b>{{ p.date ? (p.date | date:'EEE d MMM y') : '' }}</b><small><span *ngIf="p.method">{{ p.method }}</span><span *ngIf="p.receipt"> · receipt {{ p.receipt }}</span><span *ngIf="p.recorder"> · by {{ p.recorder }}</span></small></div>
          <div class="r">{{ money(p.amount) }}</div>
        </div>
        <div class="none" *ngIf="!welfarePays().length">No welfare payments recorded.</div>
        <button type="button" class="tog" (click)="wOpen = false">Close</button>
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
    .wel{margin-top:8px;border-radius:8px;padding:9px 10px;background:#e5e7eb;font-size:13.5px;border:0;width:100%;text-align:left;display:flex;justify-content:space-between;gap:8px;cursor:pointer;font:inherit;color:inherit} .wel .more{font-weight:700;white-space:nowrap}
    .wel.up_to_date,.wel.ahead{background:#d1fae5;color:#065f46} .wel.behind{background:#fef3c7;color:#92400e} .wel.not_paying{background:#fee2e2;color:#991b1b}
    .tog{margin-top:8px;border:1px solid #d1d5db;background:#fff;border-radius:8px;padding:8px 12px;font-weight:600;font-size:13.5px;cursor:pointer;width:100%}
    .list{margin-top:8px;max-height:320px;overflow-y:auto}
    .row{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid #eef0f3} .row small{display:block;color:#6b7280;font-size:12.5px;margin-top:2px}
    .row .r{font-weight:700;white-space:nowrap} .row.bad{opacity:.6} .st{background:#fee2e2;color:#991b1b;border-radius:999px;font-size:11px;padding:1px 7px;margin-left:6px}
    .shade{position:fixed;inset:0;background:rgba(17,24,39,.55);z-index:2000}
    .modal{position:fixed;z-index:2001;left:50%;top:50%;transform:translate(-50%,-50%);width:min(460px,calc(100% - 20px));max-height:calc(100vh - 20px);overflow-y:auto;background:#fff;border-radius:16px;padding:16px;box-sizing:border-box;color:#1f2937}
    .mh{display:flex;justify-content:space-between;gap:10px;align-items:flex-start} .mh h3{margin:0;font-size:18px} .mh small{color:#6b7280}
    .x{border:0;background:#f3f4f6;border-radius:999px;width:32px;height:32px;font-size:20px;cursor:pointer;line-height:1}
    .big{margin:12px 0;border-radius:10px;padding:10px 12px;font-weight:800;font-size:16px;background:#e5e7eb}
    .big.up_to_date,.big.ahead{background:#d1fae5;color:#065f46} .big.behind{background:#fef3c7;color:#92400e} .big.not_paying{background:#fee2e2;color:#991b1b}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:8px} .grid>div{background:#f9fafb;border:1px solid #eef0f3;border-radius:10px;padding:9px 10px} .grid small{display:block;color:#6b7280;font-size:12px} .grid b{font-size:17px} .red{color:#b91c1c}
    .line{font-size:14px;line-height:1.5;margin:10px 0 0}
    .sec{margin:14px 0 6px;font-weight:800;font-size:13px;color:#4b5563;text-transform:uppercase;letter-spacing:.04em}
    .months{display:flex;flex-wrap:wrap;gap:5px} .mo{font-size:12px;font-weight:700;border-radius:6px;padding:4px 7px} .mo.paid{background:#d1fae5;color:#065f46} .mo.part{background:#fef3c7;color:#92400e} .mo.owing{background:#fee2e2;color:#991b1b}
  `],
})
export class MemberPaymentHistory implements OnChanges {
  @Input() memberId: string | null = null;
  @Input() currency = 'GHS';
  h: Hist | null = null; loading = false; error = ''; open = false; wOpen = false;
  private seq = 0;

  constructor(private svc: TreasurerPublicService) {}

  ngOnChanges(c: SimpleChanges): void { if (c['memberId']) { this.h = null; this.open = false; this.wOpen = false; if (this.memberId) this.load(); } }

  get last(): Pay | null { return this.h?.payments?.find((p) => !p.status || p.status === 'completed') || this.h?.payments?.[0] || null; }
  money(n: number | null | undefined): string { return (this.currency === 'GHS' ? 'GH₵' : this.currency + ' ') + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 }); }

  owingMonths(w: any): number { return w.monthly_amount ? Math.ceil((w.amount_owed || 0) / w.monthly_amount) : 0; }
  welfarePays(): Pay[] {
    const w = this.h?.welfare; const start = w?.start_month || '';
    return (this.h?.payments || []).filter((p) => p.is_welfare && (!p.status || p.status === 'completed') && (!start || !p.date || p.date >= start));
  }
  /** One chip per month since they joined: paid, part-paid, or owing (same maths as the owed amount). */
  months(): Mo[] {
    const w = this.h?.welfare; if (!w?.start_month || !w.months_expected) return [];
    const MN = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const [y, m] = w.start_month.split('-').map(Number); const out: Mo[] = [];
    const covered = w.months_covered || 0;
    for (let i = 0; i < w.months_expected; i++) {
      const d = new Date(y, m - 1 + i, 1);
      out.push({ label: MN[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2), state: i < covered ? 'paid' : (i === covered && (w.credit || 0) > 0 ? 'part' : 'owing') });
    }
    return out.slice(-36);
  }
  hiddenMonths(): boolean { return (this.h?.welfare?.months_expected || 0) > 36; }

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
