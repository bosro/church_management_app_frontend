// src/app/features/admin/tutorials/tutorials-admin.ts
// STANDALONE super-admin page "Tutorials": add the videos your users watch (a YouTube / Vimeo link, or an uploaded file).
// Route (admin-module.ts):   { path: 'tutorials', loadComponent: () => import('./tutorials/tutorials-admin').then(m => m.TutorialsAdminComponent) },
// Sidebar, System Admin children:  { icon: 'ri-play-circle-line', label: 'Tutorials', route: '/main/admin/tutorials', active: false, roles: ['super_admin'] },
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Tutorial, TutorialsService, detectKind, tutorialThumb } from '../../tutorials/tutorials.service';

@Component({
  selector: 'app-tutorials-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div class="ta">
    <div class="top">
      <div><h1>Tutorials</h1><p class="sub">Videos that show users how the system works. They appear on every dashboard and on the Tutorials page.</p></div>
      <button type="button" class="b" (click)="openForm()">+ Add tutorial</button>
    </div>
    <div class="tip"><b>Tip:</b> upload long videos (5 to 10 minutes) to YouTube, set them to <b>Unlisted</b>, and paste the link here. It is free and plays smoothly on phones. Uploading a file here is for short clips only (Supabase's free plan allows up to 50 MB per file).</div>

    <div class="ok" *ngIf="notice">{{ notice }}</div>
    <div class="err" *ngIf="error">{{ error }}</div>
    <div class="empty" *ngIf="loading">Loading…</div>
    <div class="empty" *ngIf="!loading && !list.length && !error">No tutorials yet. Press “Add tutorial”.</div>

    <div class="item" *ngFor="let t of list" [class.off]="!t.published">
      <div class="th"><img *ngIf="thumb(t)" [src]="thumb(t)" alt=""><span *ngIf="!thumb(t)">▶</span></div>
      <div class="info">
        <b>{{ t.title }}</b>
        <div class="meta"><span class="chip">{{ t.category }}</span><span class="chip">{{ kindLabel(t.video_kind) }}</span>
          <span class="chip" [class.warn]="t.audience === 'staff'">{{ t.audience === 'all' ? 'Everyone incl. members' : 'Admins and staff' }}</span>
          <span class="chip off" *ngIf="!t.published">Hidden</span><span class="muted" *ngIf="t.duration_label">{{ t.duration_label }}</span>
          <span class="muted">{{ t.views || 0 }} view{{ t.views === 1 ? '' : 's' }} · order {{ t.sort_order }}</span></div>
      </div>
      <div class="acts"><a class="b sec as" [href]="t.video_url" target="_blank" rel="noopener noreferrer">Open</a>
        <button type="button" class="b sec" (click)="edit(t)">Edit</button>
        <button type="button" class="b sec red" (click)="remove(t)">Delete</button></div>
    </div>

    <div class="shade" *ngIf="f" (click)="close()"></div>
    <div class="modal" *ngIf="f" role="dialog" aria-modal="true">
      <h2>{{ editId ? 'Edit tutorial' : 'Add tutorial' }}</h2>
      <label>Video link (YouTube or Vimeo)</label>
      <input [(ngModel)]="f.video_url" placeholder="https://www.youtube.com/watch?v=…" inputmode="url">
      <div class="muted" *ngIf="f.video_url">Detected: <b>{{ kindLabel(detected.kind) }}</b><span *ngIf="detected.kind === 'link'"> (will open in a new tab, not play inside the app)</span></div>
      <div class="muted bad" *ngIf="f.video_url && !f.video_url.startsWith('https://')">The link must start with https://</div>
      <label class="up">{{ uploading ? 'Uploading…' : 'Or upload a short video (MP4 / WebM, up to 50 MB)' }}<input type="file" accept="video/mp4,video/webm" hidden [disabled]="uploading" (change)="pickVideo($event)"></label>

      <label>Title</label><input [(ngModel)]="f.title" maxlength="140" placeholder="e.g. How to add your first members">
      <label>Short description (optional)</label><textarea rows="2" [(ngModel)]="f.description" maxlength="600"></textarea>
      <div class="two">
        <div><label>Category</label><input [(ngModel)]="f.category" list="cats" maxlength="40" placeholder="e.g. Members"><datalist id="cats"><option *ngFor="let c of cats" [value]="c"></option></datalist></div>
        <div><label>Length (shown on the card)</label><input [(ngModel)]="f.duration_label" maxlength="20" placeholder="5 min"></div>
      </div>
      <div class="two">
        <div><label>Who can watch</label>
          <select [(ngModel)]="f.audience"><option value="staff">Church admins and staff</option><option value="all">Everyone, including members</option></select></div>
        <div><label>Order (small number = first)</label><input type="number" [(ngModel)]="f.sort_order"></div>
      </div>
      <label>Cover image</label>
      <div class="cover">
        <img *ngIf="f.thumbnail_url" [src]="f.thumbnail_url" alt="">
        <div><label class="up small">{{ f.thumbnail_url ? 'Change image' : 'Upload image' }}<input type="file" accept="image/jpeg,image/png,image/webp" hidden [disabled]="uploading" (change)="pickThumb($event)"></label>
          <button type="button" class="b sec" *ngIf="f.thumbnail_url" (click)="f.thumbnail_url = ''">Remove</button>
          <div class="muted">YouTube videos use their own cover automatically.</div></div>
      </div>
      <label class="check"><input type="checkbox" [(ngModel)]="f.published"> Show to users</label>
      <div class="err" *ngIf="formError">{{ formError }}</div>
      <div class="actions"><button type="button" class="b sec" (click)="close()" [disabled]="saving">Cancel</button>
        <button type="button" class="b" [disabled]="saving || uploading || f.title.trim().length < 3 || !f.video_url.startsWith('https://')" (click)="save()">{{ saving ? 'Saving…' : 'Save tutorial' }}</button></div>
    </div>
  </div>
  `,
  styles: [`
    .ta{padding:20px;max-width:1000px;margin:0 auto;box-sizing:border-box;color:#1f2937}
    .top{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-start;margin-bottom:12px}
    h1{margin:0 0 4px;font-size:22px} .sub,.muted{color:#6b7280;font-size:13px;margin:0} .bad{color:#b91c1c}
    .tip{background:#eef2ff;border:1px solid #c7d2fe;border-radius:12px;padding:10px 14px;font-size:13.5px;margin-bottom:14px;line-height:1.5}
    .b{background:#5b2bb5;color:#fff;border:0;border-radius:10px;padding:9px 15px;font-weight:600;cursor:pointer;font-size:13.5px}
    .b.sec{background:#fff;color:#374151;border:1px solid #d1d5db} .b.red{color:#b91c1c} .b.as{text-decoration:none;display:inline-block} .b:disabled{opacity:.5;cursor:not-allowed}
    .ok{background:#d1fae5;color:#065f46;padding:9px 12px;border-radius:8px;margin-bottom:10px} .err{background:#fee2e2;color:#991b1b;padding:9px 12px;border-radius:8px;margin:8px 0;font-size:14px}
    .empty{padding:28px;text-align:center;color:#6b7280}
    .item{display:flex;gap:14px;align-items:center;background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:10px;margin-bottom:10px;flex-wrap:wrap}
    .item.off{opacity:.6} .th{width:150px;aspect-ratio:16/9;background:#1f1147;border-radius:8px;overflow:hidden;display:flex;align-items:center;justify-content:center;color:#c4b5fd;flex:0 0 auto} .th img{width:100%;height:100%;object-fit:cover}
    .info{flex:1;min-width:200px} .meta{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px}
    .chip{background:#f3f4f6;color:#4b5563;font-size:11.5px;font-weight:700;padding:2px 9px;border-radius:999px} .chip.warn{background:#fef3c7;color:#92400e} .chip.off{background:#fee2e2;color:#991b1b}
    .acts{display:flex;gap:6px;flex-wrap:wrap}
    .shade{position:fixed;inset:0;background:rgba(17,24,39,.5);z-index:900}
    .modal{position:fixed;z-index:901;left:50%;top:50%;transform:translate(-50%,-50%);width:min(560px,calc(100% - 24px));max-height:calc(100vh - 24px);overflow-y:auto;background:#fff;border-radius:16px;padding:18px;box-sizing:border-box}
    .modal h2{margin:0 0 4px;font-size:19px}
    label:not(.check):not(.up){display:block;font-size:13px;font-weight:600;margin:12px 0 4px}
    input:not([type=checkbox]),textarea,select{width:100%;box-sizing:border-box;border:1px solid #d1d5db;border-radius:8px;padding:9px 10px;font:inherit;background:#fff}
    .two{display:grid;grid-template-columns:1fr 1fr;gap:12px} @media(max-width:520px){.two{grid-template-columns:1fr}.th{width:100%}}
    .up{display:inline-block;background:#f5f3ff;color:#5b21b6;border:1px dashed #c4b5fd;border-radius:10px;padding:9px 14px;font-weight:600;cursor:pointer;margin-top:8px;font-size:13px} .up.small{margin:0 8px 6px 0;background:#5b2bb5;color:#fff;border:0}
    .cover{display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap} .cover img{width:140px;aspect-ratio:16/9;object-fit:cover;border-radius:8px}
    .check{display:flex;gap:8px;align-items:center;margin-top:12px;font-size:13.5px;cursor:pointer} .check input{width:auto}
    .actions{display:flex;gap:8px;justify-content:flex-end;margin-top:14px}
  `],
})
export class TutorialsAdminComponent implements OnInit {
  list: Tutorial[] = []; loading = true; error = ''; notice = '';
  f: { video_url: string; title: string; description: string; category: string; duration_label: string; audience: 'staff' | 'all'; sort_order: number; thumbnail_url: string; published: boolean } | null = null;
  editId: string | null = null; formError = ''; saving = false; uploading = false;

  constructor(private svc: TutorialsService) {}
  ngOnInit(): void { this.reload(); }

  thumb = tutorialThumb;
  get cats(): string[] { return Array.from(new Set(this.list.map((t) => t.category))); }
  get detected() { return detectKind(this.f?.video_url || ''); }
  kindLabel(k: string): string { return ({ youtube: 'YouTube', vimeo: 'Vimeo', file: 'Uploaded video', link: 'Web link' } as any)[k] || k; }
  private flash(m: string): void { this.notice = m; setTimeout(() => (this.notice = ''), 4000); }

  async reload(): Promise<void> {
    this.loading = true; this.error = '';
    try { this.list = await this.svc.adminList(); }
    catch (e: any) { this.error = /Not allowed/i.test(e?.message || '') ? 'Only the super admin can manage tutorials.' : (e?.message || 'Could not load. Run tutorials.sql in Supabase first.'); }
    this.loading = false;
  }

  openForm(): void { this.editId = null; this.formError = ''; this.f = { video_url: '', title: '', description: '', category: 'Getting started', duration_label: '', audience: 'staff', sort_order: this.nextOrder(), thumbnail_url: '', published: true }; }
  private nextOrder(): number { return (this.list.reduce((m, t) => Math.max(m, t.sort_order ?? 0), 0) || 90) + 10; }
  edit(t: Tutorial): void {
    this.editId = t.id; this.formError = '';
    this.f = { video_url: t.video_url, title: t.title, description: t.description || '', category: t.category, duration_label: t.duration_label || '', audience: t.audience, sort_order: t.sort_order ?? 100, thumbnail_url: t.thumbnail_url || '', published: t.published !== false };
  }
  close(): void { if (!this.saving) this.f = null; }

  async pickVideo(ev: Event): Promise<void> {
    const file = (ev.target as HTMLInputElement).files?.[0]; (ev.target as HTMLInputElement).value = '';
    if (!file || !this.f) return;
    this.uploading = true; this.formError = '';
    try { this.f.video_url = await this.svc.upload(file); } catch (e: any) { this.formError = e?.message || 'Upload failed.'; }
    this.uploading = false;
  }
  async pickThumb(ev: Event): Promise<void> {
    const file = (ev.target as HTMLInputElement).files?.[0]; (ev.target as HTMLInputElement).value = '';
    if (!file || !this.f) return;
    this.uploading = true; this.formError = '';
    try { this.f.thumbnail_url = await this.svc.upload(file); } catch (e: any) { this.formError = e?.message || 'Upload failed.'; }
    this.uploading = false;
  }

  async save(): Promise<void> {
    if (!this.f || this.saving) return;
    this.saving = true; this.formError = '';
    try { await this.svc.adminSave(this.editId, { ...this.f }); this.f = null; this.flash('Saved.'); await this.reload(); }
    catch (e: any) { this.formError = e?.message || 'Could not save.'; }
    this.saving = false;
  }
  async remove(t: Tutorial): Promise<void> {
    if (!confirm(`Delete "${t.title}"? Users will no longer see it. (The video on YouTube is not touched.)`)) return;
    try { await this.svc.adminDelete(t.id); this.flash('Deleted.'); await this.reload(); } catch (e: any) { this.error = e?.message || 'Could not delete.'; }
  }
}
