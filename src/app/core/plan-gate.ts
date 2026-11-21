// src/app/core/plan-gate.ts  — COMPLETE FILE (replaces the old one)
// One place that decides "may this church use this paid feature right now?" and tells them WHICH plan unlocks it.
//   @RequiresPlan('export')   on a button's method   → shows the upgrade pop-up instead of running
//   PlanGate.allow('expenses')                         → true/false (pop-up shown on false)
//   PlanGate.has('giving_receipts')                    → true/false, silent (for hiding/locking UI)
// While platform_settings.enforce_plan_limits = 'false' nothing is ever blocked.
import { Subject } from 'rxjs';

export type GatedFeature =
  | 'export' | 'communications' | 'reports' | 'custom_branding'
  | 'expenses' | 'giving_receipts' | 'pledges';

export class PlanGate {
  static enforcement = false;
  static checker: ((feature: GatedFeature) => boolean) | null = null;
  /** "Starter plan (GHS 30/month)" – the cheapest plan that unlocks the feature. Set by SubscriptionService. */
  static planFinder: ((feature: GatedFeature) => string) | null = null;
  /** months of giving history this plan can see (null = all). Set by SubscriptionService. */
  static historyMonths: (() => number | null) | null = null;

  static readonly prompt$ = new Subject<{ feature: GatedFeature; message: string }>();

  private static what: Record<GatedFeature, string> = {
    export: 'Exporting data (Excel, CSV, PDF)',
    communications: 'Sending SMS and email messages',
    reports: 'Advanced reports',
    custom_branding: 'Custom branding',
    expenses: 'Expense tracking',
    giving_receipts: 'SMS and email giving receipts',
    pledges: 'Pledges',
  };

  static message(feature: GatedFeature): string {
    let plan = 'a paid plan';
    try { plan = PlanGate.planFinder?.(feature) || plan; } catch { /* keep default */ }
    return `${PlanGate.what[feature]} is available on the ${plan} and above.`;
  }

  /** Silent check (no pop-up). Never blocks when unsure. */
  static has(feature: GatedFeature): boolean {
    if (!PlanGate.enforcement || !PlanGate.checker) return true;
    try { return PlanGate.checker(feature); } catch { return true; }
  }

  /** true = go ahead. false = blocked (pop-up shown). */
  static allow(feature: GatedFeature): boolean {
    if (PlanGate.has(feature)) return true;
    PlanGate.prompt$.next({ feature, message: PlanGate.message(feature) });
    return false;
  }

  /** 'YYYY-MM-DD' = oldest giving date this plan may see, or null for no limit */
  static historyCutoff(): string | null {
    if (!PlanGate.enforcement) return null;
    let m: number | null = null;
    try { m = PlanGate.historyMonths?.() ?? null; } catch { m = null; }
    if (!m || m <= 0) return null;
    const d = new Date();
    d.setMonth(d.getMonth() - m);
    return d.toISOString().slice(0, 10);
  }
}

/** Method decorator: skip the method (and show the upgrade pop-up) when the plan lacks `feature`. */
export function RequiresPlan(feature: GatedFeature) {
  return function (_target: any, _key: string, descriptor: PropertyDescriptor) {
    const original = descriptor.value;
    descriptor.value = function (...args: any[]) {
      if (!PlanGate.allow(feature)) return;
      return original.apply(this, args);
    };
    return descriptor;
  };
}