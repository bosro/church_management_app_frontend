// src/app/features/branches/services/branch-ops.service.ts
// Talks to the functions/tables created by branch_features.sql
import { Injectable } from '@angular/core';
import { SupabaseService } from '../../../../core/services/supabase';
import { AuthService } from '../../../../core/services/auth';


export interface BranchCompareRow {
  branch_id: string; branch_name: string; city: string | null; pastor_name: string | null; is_active: boolean;
  members: number; new_members: number; prev_new_members: number;
  giving_total: number; giving_count: number; givers: number; participation_pct: number;
  services: number; attendance_total: number; avg_attendance: number;
  sms_limit: number | null; sms_used: number;
}
export interface MemberTransfer {
  id: string; member_id: string; member_name: string | null;
  from_branch_name: string | null; to_branch_name: string | null;
  reason: string | null; transferred_by_name: string | null; transferred_at: string;
}
export interface RemittanceRow {
  branch_id: string; branch_name: string; percent: number; basis: 'all' | 'tithes';
  base_amount: number; amount_due: number; amount_paid: number; balance: number;
  status: 'nothing_due' | 'outstanding' | 'partial' | 'remitted'; reference: string | null; paid_at: string | null;
}
export interface BranchSettings { branch_id: string; remit_percent: number; basis: 'all' | 'tithes'; sms_monthly_limit: number | null; }
export interface ReportOverviewRow {
  branch_id: string; branch_name: string; pastor_name: string | null; pastor_phone: string | null;
  submitted: boolean; submitted_at: string | null; attendance_avg: number | null;
  new_converts: number | null; baptisms: number | null; new_members: number | null;
  challenges: string | null; prayer_points: string | null;
}
export interface BranchReport {
  id: string; branch_id: string; period: string; attendance_avg: number | null; new_converts: number | null;
  baptisms: number | null; new_members: number | null; challenges: string | null; prayer_points: string | null; submitted_at: string;
}
export interface SimpleBranch { id: string; name: string; is_active: boolean; }

@Injectable({ providedIn: 'root' })
export class BranchOpsService {
  constructor(private supabase: SupabaseService, private auth: AuthService) {}

  private async rpc<T>(fn: string, args: Record<string, any> = {}): Promise<T> {
    const { data, error } = await this.supabase.client.rpc(fn, args);
    if (error) throw new Error(error.message);
    return data as T;
  }

  /** Branch dropdown (this church's branches) */
  async branches(): Promise<SimpleBranch[]> {
    const { data, error } = await this.supabase.client
      .from('branches').select('id, name, is_active')
      .eq('church_id', this.auth.getChurchId()).order('name');
    if (error) throw new Error(error.message);
    return (data || []) as SimpleBranch[];
  }

  // 1. comparison
  comparison(start: string, end: string): Promise<BranchCompareRow[]> {
    return this.rpc<any[]>('get_branch_comparison', { p_start: start, p_end: end }).then((rows) =>
      (rows || []).map((r) => ({
        ...r,
        members: +r.members, new_members: +r.new_members, prev_new_members: +r.prev_new_members,
        giving_total: +r.giving_total, giving_count: +r.giving_count, givers: +r.givers,
        services: +r.services, attendance_total: +r.attendance_total, avg_attendance: +r.avg_attendance,
        sms_used: +r.sms_used,
      })));
  }

  // 2. transfers
  transferMember(memberId: string, toBranchId: string | null, reason: string): Promise<{ member: string; from: string; to: string }> {
    return this.rpc('transfer_member', { p_member: memberId, p_to_branch: toBranchId, p_reason: reason || null });
  }
  async listTransfers(limit = 200): Promise<MemberTransfer[]> {
    const { data, error } = await this.supabase.client
      .from('member_transfers').select('*').order('transferred_at', { ascending: false }).limit(limit);
    if (error) throw new Error(error.message);
    return (data || []) as MemberTransfer[];
  }

  // 3. remittance
  remittanceStatement(period: string): Promise<RemittanceRow[]> {
    return this.rpc<any[]>('get_remittance_statement', { p_period: period }).then((rows) =>
      (rows || []).map((r) => ({ ...r, percent: +r.percent, base_amount: +r.base_amount, amount_due: +r.amount_due, amount_paid: +r.amount_paid, balance: +r.balance })));
  }
  recordRemittance(branchId: string, period: string, amount: number, reference: string, notes: string): Promise<void> {
    return this.rpc('record_branch_remittance', { p_branch: branchId, p_period: period, p_amount: amount, p_reference: reference || null, p_notes: notes || null });
  }
  setBranchSettings(branchId: string, percent: number, basis: string, smsLimit: number | null): Promise<void> {
    return this.rpc('set_branch_finance_settings', { p_branch: branchId, p_percent: percent, p_basis: basis, p_sms_limit: smsLimit });
  }
  async branchSettings(): Promise<BranchSettings[]> {
    const { data, error } = await this.supabase.client.from('branch_finance_settings').select('*');
    if (error) throw new Error(error.message);
    return (data || []) as BranchSettings[];
  }

  // 4. pastor reports
  submitReport(p: { period: string; attendance_avg: number | null; new_converts: number; baptisms: number; new_members: number; challenges: string; prayer_points: string }): Promise<void> {
    return this.rpc('submit_branch_report', {
      p_period: p.period, p_attendance_avg: p.attendance_avg, p_new_converts: p.new_converts, p_baptisms: p.baptisms,
      p_new_members: p.new_members, p_challenges: p.challenges, p_prayer_points: p.prayer_points,
    });
  }
  reportOverview(period: string): Promise<ReportOverviewRow[]> {
    return this.rpc<ReportOverviewRow[]>('get_report_overview', { p_period: period });
  }
  async myReports(): Promise<BranchReport[]> {
    const branchId = this.auth.getBranchId();
    if (!branchId) return [];
    const { data, error } = await this.supabase.client
      .from('branch_reports').select('*').eq('branch_id', branchId).order('period', { ascending: false }).limit(18);
    if (error) throw new Error(error.message);
    return (data || []) as BranchReport[];
  }

  // helpers
  /** yyyy-mm-dd in local time */
  ymd(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  monthStart(ym: string): string { return `${ym}-01`; }   // "2026-11" -> "2026-11-01"
  thisMonthYm(): string { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
}
