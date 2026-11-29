// src/app/features/tutorials/tutorials.service.ts
import { Injectable } from '@angular/core';
import { SupabaseService } from '../../core/services/supabase';

export type TutorialKind = 'youtube' | 'vimeo' | 'file' | 'link';
export interface Tutorial {
  id: string; title: string; description: string | null; video_url: string; video_kind: TutorialKind; video_id: string | null;
  thumbnail_url: string | null; category: string; duration_label: string | null; audience: 'staff' | 'all';
  sort_order?: number; published?: boolean; views?: number; created_at?: string;
}

const BUCKET = 'tutorials';
const MAX_MB = 50;   // Supabase free plan limit per file

export const tutorialThumb = (t: Pick<Tutorial, 'thumbnail_url' | 'video_kind' | 'video_id'>): string =>
  t.thumbnail_url || (t.video_kind === 'youtube' && t.video_id ? `https://img.youtube.com/vi/${t.video_id}/hqdefault.jpg` : '');

/** Same rules as the database, so the form can tell you the kind before you save. */
export function detectKind(url: string): { kind: TutorialKind; id: string | null } {
  const yt = /(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/|embed\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(url || '');
  if (yt) return { kind: 'youtube', id: yt[1] };
  const vm = /vimeo\.com\/(?:video\/)?([0-9]{6,12})/.exec(url || '');
  if (vm) return { kind: 'vimeo', id: vm[1] };
  if (/\.(mp4|webm)(\?.*)?$/i.test(url || '')) return { kind: 'file', id: null };
  return { kind: 'link', id: null };
}

@Injectable({ providedIn: 'root' })
export class TutorialsService {
  constructor(private supabase: SupabaseService) {}

  private async rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.supabase.client.rpc(fn, args ?? {});
    if (error) throw new Error(error.message);
    return data as T;
  }

  list(): Promise<Tutorial[]> { return this.rpc<Tutorial[]>('list_tutorials'); }
  viewed(id: string): void { this.supabase.client.rpc('tutorial_viewed', { p_id: id }).then(() => {}, () => {}); }

  adminList(): Promise<Tutorial[]> { return this.rpc<Tutorial[]>('admin_list_tutorials'); }
  async adminSave(id: string | null, data: Record<string, unknown>): Promise<void> {
    const r = await this.rpc<{ success: boolean; error?: string }>('admin_save_tutorial', { p_id: id, p_data: data });
    if (!r?.success) throw new Error(r?.error || 'Could not save.');
  }
  async adminDelete(id: string): Promise<void> {
    const r = await this.rpc<{ success: boolean; error?: string }>('admin_delete_tutorial', { p_id: id });
    if (!r?.success) throw new Error(r?.error || 'Could not delete.');
  }

  /** upload a video (mp4 / webm) or a thumbnail image; returns its public link */
  async upload(file: File): Promise<string> {
    const video = /^video\/(mp4|webm)$/.test(file.type); const image = /^image\/(jpeg|png|webp)$/.test(file.type);
    if (!video && !image) throw new Error('Choose an MP4 or WebM video, or a JPG / PNG image.');
    if (file.size > MAX_MB * 1048576) throw new Error(`That file is over ${MAX_MB} MB. For longer videos upload to YouTube (Unlisted) and paste the link instead.`);
    const ext = file.type === 'video/webm' ? 'webm' : file.type === 'video/mp4' ? 'mp4' : file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await this.supabase.client.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw new Error(error.message);
    return this.supabase.client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }
}
