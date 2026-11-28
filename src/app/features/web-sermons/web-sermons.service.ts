// src/app/features/web-sermons/web-sermons.service.ts
import { Injectable } from '@angular/core';
import { SupabaseService } from '../../core/services/supabase';
import { AuthService } from '../../core/services/auth';

export interface WebSermon {
  id: string; title: string; speaker: string | null; sermon_date: string; series: string | null; description: string | null;
  youtube_url: string; youtube_id: string; thumbnail_url: string | null; teaser_url: string | null; published?: boolean;
}
export interface PublicWebSermons { total: number; items: WebSermon[]; series: string[]; }

const IMAGES = 'church-site-images';
const TEASERS = 'church-sermon-teasers';
const MAX_TEASER_MB = 25;

/** Pull the video id out of any normal YouTube link (same rule the server uses). */
export function youtubeId(url: string): string | null {
  const m = /(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/|embed\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(url || '');
  return m ? m[1] : null;
}
export const youtubeThumb = (id: string) => `https://img.youtube.com/vi/${id}/hqdefault.jpg`;

@Injectable({ providedIn: 'root' })
export class WebSermonsService {
  constructor(private supabase: SupabaseService, private auth: AuthService) {}

  private async rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.supabase.client.rpc(fn, args ?? {});
    if (error) throw new Error(error.message);
    return data as T;
  }

  list(): Promise<WebSermon[]> { return this.rpc<WebSermon[]>('list_my_web_sermons'); }

  async save(id: string | null, data: Record<string, unknown>): Promise<void> {
    const r = await this.rpc<{ success: boolean; error?: string }>('save_my_web_sermon', { p_id: id, p_data: data });
    if (!r?.success) throw new Error(r?.error || 'Could not save the sermon.');
  }

  async remove(id: string): Promise<void> {
    const r = await this.rpc<{ success: boolean }>('delete_my_web_sermon', { p_id: id });
    if (!r?.success) throw new Error('Could not delete the sermon.');
  }

  /** public: used by the church website and the "view all" page */
  publicList(slug: string, limit = 9, offset = 0, search: string | null = null, series: string | null = null): Promise<PublicWebSermons | null> {
    return this.rpc<PublicWebSermons | null>('get_public_web_sermons', { p_slug: slug, p_limit: limit, p_offset: offset, p_search: search, p_series: series });
  }

  // ── uploads ──
  /** thumbnail image: shrunk in the browser (max 1280px) so phone photos upload quickly */
  async uploadThumbnail(file: File): Promise<string> {
    if (!file.type.startsWith('image/')) throw new Error('Please choose an image.');
    const bmp = await createImageBitmap(file).catch(() => { throw new Error('Could not read that image. Try a JPG or PNG.'); });
    const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', 0.85));
    return this.put(IMAGES, `${this.auth.getChurchId()}/sermons/${this.name('jpg')}`, blob, 'image/jpeg');
  }

  /** short teaser video (mp4 / webm, up to 25 MB) */
  async uploadTeaser(file: File): Promise<string> {
    if (!/^video\/(mp4|webm)$/.test(file.type)) throw new Error('Teaser must be an MP4 or WebM video.');
    if (file.size > MAX_TEASER_MB * 1048576) throw new Error(`Keep the teaser under ${MAX_TEASER_MB} MB (about 20 to 30 seconds).`);
    const ext = file.type === 'video/webm' ? 'webm' : 'mp4';
    return this.put(TEASERS, `${this.auth.getChurchId()}/${this.name(ext)}`, file, file.type);
  }

  private name(ext: string): string { return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`; }
  private async put(bucket: string, path: string, body: Blob, type: string): Promise<string> {
    const { error } = await this.supabase.client.storage.from(bucket).upload(path, body, { contentType: type, upsert: false });
    if (error) throw new Error(error.message);
    return this.supabase.client.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  }
}
