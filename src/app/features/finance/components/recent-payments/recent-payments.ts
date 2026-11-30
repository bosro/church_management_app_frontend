// src/app/features/finance/recent-payments/recent-payments.ts
// STANDALONE page "Recent payments" for church admins and finance officers.
// Shows what was paid lately (e.g. owing members paying welfare on Sunday), who recorded each payment, and how welfare members stand NOW.
// NO sidebar item and NO route: it opens INSIDE the Finance overview when you press the "Recent payments" button.
//   <app-recent-payments *ngIf="showRecent" [embedded]="true" (closed)="showRecent = false"></app-recent-payments>
// (FinanceModule: add RecentPaymentsComponent to `imports`.)
import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SupabaseService } from '../../../../core/services/supabase';
import { PageShellComponent } from '../../../../shared/page-shell/page-shell';


interface WNow { standing: string; owed: number; covered: number; expected: number; paid_through: string | null; monthly: number; }
interface Pay { id: string; date: string | null; created_at: string | null; member_id: string | null; member_name: string; member_number: string | null; amount: number; status: string; category: string; is_welfare: boolean; method: string | null; receipt: string | null; recorder: string | null; welfare_now: WNow | null; }
interface Rec { name: string; count: number; total: number; last_at: string | null; }

@Component({
  selector: 'app-recent-payments',
  standalone: true,
  imports: [CommonModule, FormsModule, PageShellComponent],
  template: `
  <ng-container *ngIf="embedded; else shell"><ng-container *ngTemplateOutlet="body"></ng-container></ng-container>
  <ng-template #shell><app-page-shell><ng-container *ngTemplateOutlet="body"></ng-container></app-page-shell></ng-template>
  <ng-template #body>
  <div class="rp" [class.emb]="embedded">
    <div class="top"><div><h1>Recent payments</h1><p class="sub">See who paid, what for, and who recorded it. Welfare payments show how the person stands now.</p></div>
      <div class="tb"><button type="button" class="b sec" (click)="load()" [disabled]="loading">{{ loading ? 'Loading…' : 'Refresh' }}</button>
        <button type="button" class="b sec" *ngIf="embedded" (click)="closed.emit()">Close</button></div></div>

    <div class="filters">
      <div class="chips"><button type="button" *ngFor="let d of ranges" [class.on]="days === d.v" (click)="days = d.v; load()">{{ d.t }}</button></div>
      <label class="chk" *ngIf="welfareEnabled"><input type="checkbox" [(ngModel)]="welfareOnly" (change)="load()"> Welfare only</label>
      <select [(ngModel)]="recorderFilter" *ngIf="recorders.length > 1"><option value="">Everyone who recorded</option><option *ngFor="let r of recorders" [value]="r.name">{{ r.name }}</option></select>
      <input type="search" [(ngModel)]="search" placeholder="Search a name">
    </div>

    <div class="err" *ngIf="error">{{ error }}</div>

    <div class="sum" *ngIf="!error && totals">
      <div><small>Payments</small><b>{{ totals.count }}</b></div>
      <div><small>Total</small><b>{{ money(totals.total) }}</b></div>
      <div><small>New in the last 24 hours</small><b>{{ newCount }}</b></div>
    </div>

    <div class="recs" *ngIf="recorders.length">
      <div class="sec">Who recorded</div>
      <div class="rec" *ngFor="let r of recorders"><b>{{ r.name }}</b><span>{{ r.count }} payment{{ r.count === 1 ? '' : 's' }} · {{ money(r.total) }}</span><small *ngIf="r.last_at">last {{ r.last_at | date:'EEE d MMM, h:mm a' }}</small></div>
      <small class="note">“Online / not recorded” means an online payment, or one saved before names were tracked.</small>
    </div>

    <div class="empty" *ngIf="!loading && !error && !shown.length">No payments in this period.</div>

    <ng-container *ngFor="let day of days_grouped">
      <div class="day">{{ day.label }}<span>{{ day.items.length }} · {{ money(day.total) }}</span></div>
      <div class="row" *ngFor="let p of day.items" [class.fresh]="isNew(p)" [class.bad]="p.status !== 'completed'">
        <div class="l">
          <b>{{ p.member_name || 'Visitor / anonymous' }}</b>
          <span class="tag new" *ngIf="isNew(p)">NEW</span><span class="tag wel" *ngIf="p.is_welfare">Welfare</span><span class="tag off" *ngIf="p.status !== 'completed'">{{ p.status }}</span>
          <small>{{ p.category }}<span *ngIf="p.method"> · {{ p.method }}</span><span *ngIf="p.receipt"> · receipt {{ p.receipt }}</span> · recorded {{ p.created_at ? (p.created_at | date:'h:mm a') : '' }} by <b>{{ p.recorder || 'Online / not recorded' }}</b></small>
          <small class="wn" *ngIf="p.is_welfare && p.welfare_now as w" [ngClass]="w.standing">
            Welfare now: <ng-container [ngSwitch]="w.standing"><ng-container *ngSwitchCase="'up_to_date'">paid up to date</ng-container><ng-container *ngSwitchCase="'ahead'">paid ahead</ng-container><ng-container *ngSwitchCase="'behind'">still owes {{ money(w.owed) }}</ng-container><ng-container *ngSwitchCase="'not_paying'">has not paid yet</ng-container><ng-container *ngSwitchDefault>{{ w.standing }}</ng-container></ng-container>
            · {{ w.covered }} of {{ w.expected }} months paid</small>
        </div>
        <div class="r">{{ money(p.amount) }}</div>
      </div>
    </ng-container>
    <small class="note" *ngIf="shown.length >= 300">Showing the newest 300. Choose a shorter period or search for a name.</small>
  </div>
  </ng-template>
  `,
  styles: [`
    .rp{padding:20px;max-width:900px;margin:0 auto;color:#1f2937;box-sizing:border-box} .rp.emb{max-width:none;margin:0 0 16px;padding:16px;background:#fff;border:1px solid #e5e7eb;border-radius:14px} .tb{display:flex;gap:8px}
    .top{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px} h1{margin:0 0 4px;font-size:22px} .sub,.note,.empty{color:#6b7280;font-size:13px;margin:0} .empty{padding:24px;text-align:center}
    .b{background:#5b21b6;color:#fff;border:0;border-radius:10px;padding:9px 15px;font-weight:600;cursor:pointer} .b.sec{background:#fff;color:#374151;border:1px solid #d1d5db} .b:disabled{opacity:.5}
    .filters{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px} .filters input[type=search],.filters select{border:1px solid #d1d5db;border-radius:8px;padding:8px 10px;font:inherit;min-width:150px}
    .chips{display:flex;gap:6px;flex-wrap:wrap} .chips button{border:1px solid #d1d5db;background:#fff;border-radius:999px;padding:6px 13px;font-weight:600;font-size:13px;cursor:pointer} .chips button.on{background:#5b21b6;color:#fff;border-color:#5b21b6}
    .chk{display:flex;gap:6px;align-items:center;font-size:13.5px;font-weight:600}
    .err{background:#fee2e2;color:#991b1b;border-radius:8px;padding:9px 12px;margin:8px 0}
    .sum{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px} .sum>div{background:#f9fafb;border:1px solid #eef0f3;border-radius:10px;padding:10px} .sum small{display:block;color:#6b7280;font-size:12px} .sum b{font-size:18px}
    .recs{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:10px 12px;margin-bottom:12px} .sec{font-weight:800;font-size:12.5px;text-transform:uppercase;letter-spacing:.04em;color:#4b5563;margin-bottom:6px}
    .rec{display:flex;gap:10px;flex-wrap:wrap;align-items:baseline;padding:4px 0;font-size:14px} .rec span{color:#4b5563} .rec small{color:#6b7280}
    .day{display:flex;justify-content:space-between;margin:16px 0 4px;font-weight:800;font-size:13.5px;color:#374151} .day span{color:#6b7280;font-weight:600}
    .row{display:flex;justify-content:space-between;gap:12px;padding:10px 12px;background:#fff;border:1px solid #eef0f3;border-radius:10px;margin-bottom:6px} .row.fresh{border-color:#c4b5fd;background:#faf5ff} .row.bad{opacity:.6}
    .row .l small{display:block;color:#6b7280;font-size:12.5px;margin-top:2px} .row .r{font-weight:800;white-space:nowrap}
    .tag{font-size:10.5px;font-weight:800;border-radius:999px;padding:2px 8px;margin-left:6px} .tag.new{background:#5b21b6;color:#fff} .tag.wel{background:#ede9fe;color:#5b21b6} .tag.off{background:#fee2e2;color:#991b1b}
    .wn{font-weight:700} .wn.behind,.wn.not_paying{color:#b45309} .wn.up_to_date,.wn.ahead{color:#047857}
    @media(max-width:520px){.sum{grid-template-columns:1fr 1fr}}
  `],
})
export class RecentPaymentsComponent implements OnInit {
  @Input() embedded = false;
  @Output() closed = new EventEmitter<void>();
  ranges = [{ t: 'Today', v: 0 }, { t: '7 days', v: 7 }, { t: '30 days', v: 30 }, { t: '90 days', v: 90 }];
  days = 7; welfareOnly = false; welfareEnabled = false; recorderFilter = ''; search = '';
  payments: Pay[] = []; recorders: Rec[] = []; totals: { count: number; total: number } | null = null;
  loading = false; error = '';

  constructor(private supabase: SupabaseService) {}
  ngOnInit(): void { this.load(); }

  money(n: number | null | undefined): string { return 'GH₵' + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 }); }
  isNew(p: Pay): boolean { return !!p.created_at && Date.now() - new Date(p.created_at).getTime() < 24 * 3600 * 1000; }
  get newCount(): number { return this.payments.filter((p) => this.isNew(p) && p.status === 'completed').length; }

  get shown(): Pay[] {
    const q = this.search.trim().toLowerCase();
    return this.payments.filter((p) => (!this.recorderFilter || (p.recorder || 'Online / not recorded') === this.recorderFilter)
      && (!q || (p.member_name || '').toLowerCase().includes(q) || (p.member_number || '').toLowerCase().includes(q)));
  }
  get days_grouped(): { label: string; items: Pay[]; total: number }[] {
    const map = new Map<string, Pay[]>();
    for (const p of this.shown) { const k = (p.date || p.created_at || '').slice(0, 10); (map.get(k) || map.set(k, []).get(k)!).push(p); }
    return Array.from(map.entries()).map(([k, items]) => ({
      label: k ? new Date(k + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }) : 'Date unknown',
      items, total: items.filter((i) => i.status === 'completed').reduce((s, i) => s + Number(i.amount || 0), 0),
    }));
  }

  async load(): Promise<void> {
    this.loading = true; this.error = '';
    const { data, error } = await this.supabase.client.rpc('admin_recent_payments', { p_days: this.days, p_welfare_only: this.welfareOnly, p_limit: 300 });
    if (error) this.error = /admin_recent_payments/.test(error.message) ? 'Not switched on yet (run recent_payments.sql in Supabase).' : 'Could not load: ' + error.message;
    else if (!data?.success) this.error = data?.error || 'Could not load.';
    else { this.payments = data.payments || []; this.recorders = data.recorders || []; this.totals = data.totals; this.welfareEnabled = !!data.welfare_enabled; }
    this.loading = false;
  }
}
