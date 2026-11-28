// src/app/features/prayer/prayer.service.ts
// Talks to the functions created by prayer_requests.sql
import { Injectable } from '@angular/core';
import { SupabaseService } from '../../core/services/supabase';

export type PrayerStatus = 'open' | 'praying' | 'answered' | 'archived';
export type PrayerCategory = 'general' | 'healing' | 'family' | 'finance' | 'guidance' | 'thanksgiving' | 'other';

export interface MyPrayerRequest {
  id: string; category: PrayerCategory; request: string; is_anonymous: boolean; status: PrayerStatus;
  pastor_response: string | null; responded_at: string | null; answered_at: string | null; created_at: string;
}
export interface InboxPrayerRequest {
  id: string; requester_name: string | null; category: PrayerCategory; request: string; is_anonymous: boolean;
  status: PrayerStatus; pastor_response: string | null; responded_at: string | null; created_at: string; branch_id: string | null;
}

@Injectable({ providedIn: 'root' })
export class PrayerService {
  constructor(private supabase: SupabaseService) {}

  private async rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.supabase.client.rpc(fn, args ?? {});
    if (error) throw new Error(error.message);
    return data as T;
  }

  async submit(request: string, category: PrayerCategory, anonymous: boolean): Promise<void> {
    const r = await this.rpc<{ success: boolean; message?: string }>('submit_prayer_request',
      { p_request: request, p_category: category, p_anonymous: anonymous });
    if (!r?.success) throw new Error(r?.message || 'Could not send your request.');
  }

  myRequests(): Promise<MyPrayerRequest[]> { return this.rpc<MyPrayerRequest[]>('get_my_prayer_requests'); }

  async updateMine(id: string, action: 'answered' | 'withdraw'): Promise<void> {
    const r = await this.rpc<{ success: boolean; message?: string }>('update_my_prayer_request', { p_id: id, p_action: action });
    if (!r?.success) throw new Error(r?.message || 'Could not update the request.');
  }

  inbox(status: PrayerStatus | 'all'): Promise<InboxPrayerRequest[]> {
    return this.rpc<InboxPrayerRequest[]>('get_prayer_inbox', { p_status: status === 'all' ? null : status });
  }

  async respond(id: string, status: PrayerStatus, response: string | null): Promise<void> {
    const r = await this.rpc<{ success: boolean; message?: string }>('respond_prayer_request',
      { p_id: id, p_status: status, p_response: response });
    if (!r?.success) throw new Error(r?.message || 'Could not save.');
  }

  openCount(): Promise<number> { return this.rpc<number>('get_prayer_open_count'); }
}
