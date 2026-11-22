// src/app/shared/components/plan-limits-card/plan-limits-card.ts  (NEW, standalone)
// Shows a church (mainly Free ones) what its plan includes, how much it has used, what is locked,
// and what the next plan unlocks. Use:  <app-plan-limits-card></app-plan-limits-card>
// Import it in the MODULE that uses it:  imports: [ ..., PlanLimitsCard ]
import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { Subscription } from 'rxjs';
import { SubscriptionService, SubscriptionPlan, SubscriptionStatus } from '../../../core/services/subscription.service';

interface Bar { label: string; used: number; limit: number; pct: number; }

@Component({
  selector: 'app-plan-limits-card',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
  <div class="plc" *ngIf="status && show">
    <div class="plc-head">
      <div><b>Your plan: {{ status.plan.name }}</b>
        <span *ngIf="status.state === 'free'"> · free forever</span></div>
      <a class="plc-btn" routerLink="/main/settings" [queryParams]="{ tab: 'subscription' }">See plans &amp; upgrade</a>
    </div>

    <div class="plc-bars" *ngIf="bars.length">
      <div class="plc-bar" *ngFor="let b of bars">
        <div class="plc-row"><span>{{ b.label }}</span><span>{{ b.used }} / {{ b.limit }}</span></div>
        <div class="plc-track"><i [style.width.%]="b.pct" [class.full]="b.pct >= 100" [class.warn]="b.pct >= 80 && b.pct < 100"></i></div>
      </div>
    </div>

    <div class="plc-locked" *ngIf="locked.length">
      <div class="plc-sub">Not on your plan</div>
      <ul><li *ngFor="let l of locked">🔒 {{ l }}</li></ul>
    </div>

    <div class="plc-next" *ngIf="next">
      <b>{{ next.name }}</b> — {{ next.currency }} {{ next.price_monthly | number:'1.0-2' }}/month
      <span *ngIf="next.tagline"> · {{ next.tagline }}</span>
    </div>
  </div>`,
  styles: [`
    .plc{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:16px;margin-bottom:16px;font-size:14px}
    .plc-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px}
    .plc-btn{background:#5b2bb5;color:#fff;border-radius:999px;padding:8px 16px;font-weight:600;text-decoration:none;font-size:13px}
    .plc-bars{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin-bottom:12px}
    .plc-row{display:flex;justify-content:space-between;color:#4b5563;font-size:13px;margin-bottom:4px}
    .plc-track{height:6px;background:#eef0f3;border-radius:6px;overflow:hidden}
    .plc-track i{display:block;height:100%;background:#5b2bb5;border-radius:6px}
    .plc-track i.warn{background:#f59e0b}.plc-track i.full{background:#dc2626}
    .plc-sub{font-weight:600;margin-bottom:4px}
    .plc-locked ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:2px 16px;color:#4b5563}
    .plc-next{margin-top:12px;background:#f5f0ff;border-radius:10px;padding:10px 12px;color:#3b1d7a}
  `],
})
export class PlanLimitsCard implements OnInit, OnDestroy {
  status: SubscriptionStatus | null = null;
  bars: Bar[] = [];
  locked: string[] = [];
  next: SubscriptionPlan | null = null;
  show = true;
  private sub?: Subscription;
  private plans: SubscriptionPlan[] = [];

  constructor(private subs: SubscriptionService) { }

  ngOnInit(): void {
    this.subs.getPlans().subscribe((p) => { this.plans = p || []; this.build(); });
    this.sub = this.subs.status$.subscribe((s) => { this.status = s; this.build(); });
  }
  ngOnDestroy(): void { this.sub?.unsubscribe(); }

  private build(): void {
    const s = this.status;
    if (!s) return;
    const p: any = s.plan;
    const u: any = s.usage;
    const defs: [string, string, number | null | undefined][] = [
      ['Members', 'members', p.max_members], ['Users', 'users', p.max_users], ['Events', 'events', p.max_events],
      ['Forms', 'forms', p.max_forms], ['Ministries', 'ministries', p.max_ministries], ['Branches', 'branches', p.max_branches],
    ];
    this.bars = defs.filter(([, , lim]) => lim != null)
      .map(([label, key, lim]) => ({ label, used: u[key] ?? 0, limit: lim as number, pct: Math.min(100, Math.round(((u[key] ?? 0) / (lim as number || 1)) * 100)) }));
    if (p.sms_monthly_limit != null && p.sms_monthly_limit > 0) {
      this.bars.push({ label: 'SMS this month', used: s.sms_used ?? 0, limit: p.sms_monthly_limit, pct: Math.min(100, Math.round(((s.sms_used ?? 0) / p.sms_monthly_limit) * 100)) });
    }

    const L: string[] = [];
    if (p.can_export === false) L.push('Export to Excel / PDF');
    if (p.can_send_communications === false) L.push('Send SMS & email to members');
    if (p.can_use_reports === false) L.push('Advanced reports');
    if (p.can_track_expenses === false) L.push('Expense tracking');
    if (p.can_send_giving_receipts === false) L.push('SMS & email giving receipts');
    if (p.can_use_pledges === false) L.push('Pledges');
    if (p.can_custom_branding === false) L.push('Custom branding on your pages');
    if (p.max_giving_categories != null) L.push(`Only ${p.max_giving_categories} giving categories`);
    if (p.history_months) L.push(`Giving history limited to the last ${p.history_months} months`);
    this.locked = L;

    const cur = Number(p.price_monthly) || 0;
    this.next = this.plans.filter((x) => Number(x.price_monthly) > cur)
      .sort((a, b) => Number(a.price_monthly) - Number(b.price_monthly))[0] || null;
    // Only for the entry-level plans (Free, Starter). Paid plans such as Growth / Premium never see this card.
    const tier = String(s.tier || p.id || '').toLowerCase();
    const entryLevel = tier === 'free' || tier === 'starter';
    this.show = entryLevel && (this.bars.length > 0 || this.locked.length > 0);
  }
}