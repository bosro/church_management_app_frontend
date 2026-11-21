// src/app/features/communications/services/message-templates.service.ts
import { Injectable } from '@angular/core';
import { SupabaseService } from '../../../core/services/supabase';
import { AuthService } from '../../../core/services/auth';

export interface SavedTemplate {
  id: string;
  name: string;
  message: string;
}

@Injectable({ providedIn: 'root' })
export class MessageTemplatesService {
  constructor(private supabase: SupabaseService, private auth: AuthService) {}

  async list(): Promise<SavedTemplate[]> {
    const { data, error } = await this.supabase.client
      .from('message_templates')
      .select('id, name, message')
      .eq('church_id', this.auth.getChurchId())
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []) as SavedTemplate[];
  }

  async save(name: string, message: string): Promise<SavedTemplate> {
    const { data, error } = await this.supabase.client
      .from('message_templates')
      .insert({ church_id: this.auth.getChurchId(), name: name.trim(), message })
      .select('id, name, message')
      .single();
    if (error) throw new Error(error.message);
    return data as SavedTemplate;
  }

  async remove(id: string): Promise<void> {
    const { error } = await this.supabase.client.from('message_templates').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }
}