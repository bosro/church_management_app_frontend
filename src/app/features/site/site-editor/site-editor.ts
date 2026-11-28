import { Component, OnInit } from '@angular/core';
import { AuthService } from '../../../core/services/auth';
import { SupabaseService } from '../../../core/services/supabase';


const BUCKET = 'church-site-images';
const MAX_PHOTOS = 12;

@Component({ selector: 'app-site-editor', standalone: false, templateUrl: './site-editor.html' })
export class SiteEditor implements OnInit {
  loading = true; saving = false; allowed = true; msg = ''; err = '';
  slug = ''; published = false; churchName = '';
  c: any = { services: [], leaders: [], announcements: [], gallery: [], color: '#4f46e5' };
  base = location.origin;
  uploading = false;
  newUrl = '';
  maxPhotos = MAX_PHOTOS;
  constructor(private supabase: SupabaseService, private auth: AuthService) {}

  async ngOnInit() {
    const { data, error } = await this.supabase.client.rpc('get_my_site');
    this.loading = false;
    if (error || !data) { this.err = error?.message || 'Could not load'; return; }
    this.allowed = data.allowed; this.slug = data.slug; this.published = data.published; this.churchName = data.church_name;
    this.c = { services: [], leaders: [], announcements: [], gallery: [], color: '#4f46e5', ...(data.content || {}) };
    if (!Array.isArray(this.c.gallery)) this.c.gallery = [];
  }
  add(list: 'services' | 'leaders' | 'announcements') {
    this.c[list].push(list === 'services' ? { name: '', day: 'Sunday', time: '' } : list === 'leaders' ? { name: '', role: '', photo: '' } : { title: '', date: new Date().toISOString().slice(0, 10), text: '' });
  }
  remove(list: string, i: number) { this.c[list].splice(i, 1); }

  // ── photo uploads ──
  /** shrink the photo in the browser first (max 1600px, JPEG) so phone photos upload quickly on mobile data */
  private async shrink(file: File): Promise<Blob> {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', 0.85));
  }

  private async uploadOne(file: File): Promise<string> {
    if (!file.type.startsWith('image/')) throw new Error(file.name + ' is not an image.');
    let blob: Blob;
    try { blob = await this.shrink(file); }
    catch { throw new Error('Could not read ' + file.name + '. Try a JPG or PNG photo.'); }
    const churchId = this.auth.getChurchId();
    const path = `${churchId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    const { error } = await this.supabase.client.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false });
    if (error) throw new Error(error.message);
    return this.supabase.client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  async pickGallery(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const files = Array.from(input.files || []); input.value = '';
    if (!files.length) return;
    this.err = ''; this.msg = ''; this.uploading = true;
    try {
      for (const f of files) {
        if (this.c.gallery.length >= MAX_PHOTOS) { this.err = `You can add up to ${MAX_PHOTOS} photos.`; break; }
        this.c.gallery.push(await this.uploadOne(f));
      }
      if (!this.err) this.msg = 'Photos added. Press Save to publish the changes.';
    } catch (e: any) { this.err = e?.message || 'Upload failed. Check your connection and try again.'; }
    this.uploading = false;
  }

  async pickBanner(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0]; input.value = '';
    if (!f) return;
    this.err = ''; this.msg = ''; this.uploading = true;
    try { this.c.hero_image = await this.uploadOne(f); this.msg = 'Banner added. Press Save to publish the changes.'; }
    catch (e: any) { this.err = e?.message || 'Upload failed. Check your connection and try again.'; }
    this.uploading = false;
  }

  addGalleryUrl() {
    const u = this.newUrl.trim();
    if (!/^https?:\/\//i.test(u)) { this.err = 'A web address must start with https://'; return; }
    if (this.c.gallery.length >= MAX_PHOTOS) { this.err = `You can add up to ${MAX_PHOTOS} photos.`; return; }
    this.err = ''; this.c.gallery.push(u); this.newUrl = '';
  }

  async save() {
    this.saving = true; this.msg = ''; this.err = '';
    this.c.gallery = (this.c.gallery || []).filter((x: string) => /^https?:\/\//i.test(x));
    const { data, error } = await this.supabase.client.rpc('save_my_site', { p_slug: this.slug, p_content: this.c, p_published: this.published });
    this.saving = false;
    if (error || !data?.success) { this.err = error?.message || data?.error || 'Could not save'; return; }
    this.slug = data.slug; this.msg = this.published ? 'Saved — your website is live.' : 'Saved as draft (not public yet).';
  }
}
