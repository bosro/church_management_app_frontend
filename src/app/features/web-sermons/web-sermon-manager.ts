// src/app/features/web-sermons/web-sermon-manager.ts
// STANDALONE: add / edit / delete sermons shown on the church website.
// It now lives INSIDE the website editor:  <app-web-sermon-manager [embedded]="true"></app-web-sermon-manager>
// (no separate sidebar button). Without [embedded] it still works as a full page, so an old /main/website-sermons link keeps working.
import { Component, Input, OnInit } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { WebSermon, WebSermonsService, youtubeId, youtubeThumb } from './web-sermons.service';
import { PageShellComponent } from '../../shared/page-shell/page-shell';

@Component({
  selector: 'app-web-sermon-manager',
  standalone: true,
  imports: [CommonModule, FormsModule, PageShellComponent],
  template: `
  <app-page-shell *ngIf="!embedded"><ng-container *ngTemplateOutlet="body"></ng-container></app-page-shell>
  <ng-container *ngIf="embedded"><ng-container *ngTemplateOutlet="body"></ng-container></ng-container>

  <ng-template #body>
  <div class="sm" [class.emb]="embedded">
    <button type="button" class="back" *ngIf="!embedded" (click)="goBack()"><span aria-hidden="true">←</span> Back</button>
    <div class="top">
      <div><h1 *ngIf="!embedded">Sermons</h1><p class="sub">Add a thumbnail and the YouTube link. Your church website shows the newest sermons and a “View all” page. Sermons save by themselves; you do not need to press the website's Save button.</p></div>
      <button type="button" class="b" (click)="startNew()">+ Add sermon</button>
    </div>

    <div class="err" *ngIf="error && !editing">{{ error }}</div>
    <div class="empty" *ngIf="loading">Loading…</div>
    <div class="empty" *ngIf="!loading && !list.length">No sermons yet. Press “Add sermon” to share your first one.</div>

    <div class="grid">
      <div class="card" *ngFor="let s of list">
        <div class="thumb"><img [src]="s.thumbnail_url || thumb(s.youtube_id)" alt=""><span class="draft" *ngIf="s.published === false">Draft</span></div>
        <div class="body">
          <b>{{ s.title }}</b>
          <div class="muted">{{ s.sermon_date | date:'mediumDate' }}<span *ngIf="s.speaker"> · {{ s.speaker }}</span><span *ngIf="s.series"> · {{ s.series }}</span></div>
          <div class="actions">
            <a class="link" [href]="s.youtube_url" target="_blank" rel="noopener">Open on YouTube</a>
            <button type="button" class="b sec" (click)="edit(s)">Edit</button>
            <button type="button" class="b sec del" (click)="remove(s)">Delete</button>
          </div>
        </div>
      </div>
    </div>

    <!-- add / edit -->
    <div class="shade" *ngIf="editing" (click)="closeForm()"></div>
    <div class="modal" *ngIf="editing" role="dialog" aria-modal="true">
      <h2>{{ editId ? 'Edit sermon' : 'Add a sermon' }}</h2>

      <label>YouTube link</label>
      <input [(ngModel)]="f.youtube_url" (ngModelChange)="onLink()" placeholder="https://www.youtube.com/watch?v=…" inputmode="url">
      <div class="muted bad" *ngIf="f.youtube_url && !ytId">That does not look like a YouTube link.</div>

      <label>Title</label><input [(ngModel)]="f.title" maxlength="160" placeholder="e.g. Faith that moves mountains">
      <div class="two">
        <div><label>Preacher / speaker</label><input [(ngModel)]="f.speaker" placeholder="Pastor …"></div>
        <div><label>Date preached</label><input type="date" [(ngModel)]="f.sermon_date"></div>
      </div>
      <label>Series (optional)</label><input [(ngModel)]="f.series" placeholder="e.g. Walking in Faith" list="series-list">
      <datalist id="series-list"><option *ngFor="let s of seriesNames" [value]="s"></option></datalist>
      <label>Short description (optional)</label><textarea rows="3" [(ngModel)]="f.description" maxlength="600"></textarea>

      <label>Thumbnail</label>
      <div class="thumbrow">
        <img class="prev" [src]="f.thumbnail_url || (ytId ? thumb(ytId) : '')" alt="" *ngIf="f.thumbnail_url || ytId">
        <div>
          <label class="up">{{ f.thumbnail_url ? 'Change image' : 'Upload your own image' }}<input type="file" accept="image/*" hidden [disabled]="busy" (change)="pickImage($event)"></label>
          <button type="button" class="b sec" *ngIf="f.thumbnail_url" (click)="f.thumbnail_url = ''">Use YouTube thumbnail</button>
          <div class="muted">Without an upload we use the video’s own YouTube thumbnail.</div>
        </div>
      </div>

      <label>Short teaser video (optional)</label>
      <div class="thumbrow">
        <video *ngIf="f.teaser_url" class="prev" [src]="f.teaser_url" muted playsinline controls preload="metadata"></video>
        <div>
          <label class="up">{{ f.teaser_url ? 'Change teaser' : 'Upload teaser (MP4/WebM)' }}<input type="file" accept="video/mp4,video/webm" hidden [disabled]="busy" (change)="pickTeaser($event)"></label>
          <button type="button" class="b sec" *ngIf="f.teaser_url" (click)="f.teaser_url = ''">Remove</button>
          <div class="muted">A 20 to 30 second preview, up to 25 MB. It plays silently on the card; the full sermon opens on YouTube.</div>
        </div>
      </div>

      <label class="check"><input type="checkbox" [(ngModel)]="f.published"> Show on my church website</label>

      <div class="err" *ngIf="error">{{ error }}</div>
      <div class="actions end">
        <button type="button" class="b sec" (click)="closeForm()" [disabled]="saving">Cancel</button>
        <button type="button" class="b" (click)="save()" [disabled]="saving || busy || !ytId || f.title.trim().length < 2">{{ busy ? 'Uploading…' : saving ? 'Saving…' : 'Save sermon' }}</button>
      </div>
    </div>
  </div>
  </ng-template>
  `,
  styles: [`
    .sm{padding:20px;max-width:1100px;margin:0 auto;box-sizing:border-box}
    .sm.emb{padding:0;max-width:none}
    .back{display:inline-flex;gap:8px;align-items:center;background:#fff;border:1px solid #d1d5db;border-radius:999px;padding:8px 16px;font-size:14px;font-weight:600;cursor:pointer;margin-bottom:12px}
    .top{display:flex;gap:12px;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;margin-bottom:14px}
    h1{margin:0 0 4px;font-size:22px} .sub{margin:0;color:#6b7280;font-size:14px;max-width:560px}
    .b{background:#5b2bb5;color:#fff;border:0;border-radius:10px;padding:10px 16px;font-weight:600;cursor:pointer;font-size:14px}
    .b.sec{background:#fff;color:#374151;border:1px solid #d1d5db} .b.del{color:#b91c1c} .b:disabled{opacity:.5;cursor:not-allowed}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}
    .card{background:#fff;border:1px solid #e5e7eb;border-radius:14px;overflow:hidden}
    .thumb{position:relative;aspect-ratio:16/9;background:#111827} .thumb img{width:100%;height:100%;object-fit:cover;display:block}
    .draft{position:absolute;top:8px;left:8px;background:#f59e0b;color:#fff;font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px}
    .body{padding:12px 14px} .muted{color:#6b7280;font-size:12.5px} .bad{color:#b91c1c}
    .actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px} .actions.end{justify-content:flex-end}
    .link{color:#5b2bb5;font-weight:600;font-size:13px;text-decoration:none;margin-right:auto}
    .empty{padding:30px;text-align:center;color:#6b7280}
    .err{background:#fee2e2;color:#991b1b;padding:9px 12px;border-radius:8px;margin:10px 0;font-size:14px}
    .shade{position:fixed;inset:0;background:rgba(17,24,39,.5);z-index:900}
    .modal{position:fixed;z-index:901;left:50%;top:50%;transform:translate(-50%,-50%);width:min(620px,calc(100% - 24px));max-height:calc(100vh - 24px);overflow-y:auto;background:#fff;border-radius:16px;padding:18px;box-sizing:border-box}
    .modal h2{margin:0 0 6px;font-size:19px}
    label{display:block;font-size:13px;font-weight:600;color:#374151;margin:12px 0 4px}
    input,textarea{width:100%;box-sizing:border-box;border:1px solid #d1d5db;border-radius:8px;padding:9px 10px;font:inherit;font-size:14px}
    .two{display:grid;grid-template-columns:1fr 1fr;gap:12px} @media(max-width:520px){.two{grid-template-columns:1fr}}
    .check{display:flex;gap:8px;align-items:center;font-weight:500} .check input{width:auto}
    .thumbrow{display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap}
    .prev{width:160px;aspect-ratio:16/9;object-fit:cover;border-radius:10px;background:#111827}
    .up{display:inline-block;background:#5b2bb5;color:#fff;border-radius:10px;padding:9px 14px;font-weight:600;cursor:pointer;margin:0 8px 6px 0;font-size:13.5px}
  `],
})
export class WebSermonManagerComponent implements OnInit {
  /** true when shown inside the website editor (no page frame, no back button) */
  @Input() embedded = false;
  list: WebSermon[] = []; loading = true; error = '';
  editing = false; editId: string | null = null; saving = false; busy = false; ytId: string | null = null;
  f = this.blank();

  constructor(private svc: WebSermonsService, private location: Location, private router: Router) {}
  ngOnInit(): void { this.reload(); }

  thumb = youtubeThumb;
  get seriesNames(): string[] { return Array.from(new Set(this.list.map((s) => s.series).filter(Boolean) as string[])); }
  private blank() { return { youtube_url: '', title: '', speaker: '', sermon_date: new Date().toISOString().slice(0, 10), series: '', description: '', thumbnail_url: '', teaser_url: '', published: true }; }

  goBack(): void { if (window.history.length > 1) this.location.back(); else this.router.navigate(['/main/dashboard']); }
  async reload(): Promise<void> {
    this.loading = true; this.error = '';
    try { this.list = await this.svc.list(); } catch (e: any) { this.error = e?.message || 'Could not load sermons.'; }
    this.loading = false;
  }

  startNew(): void { this.editId = null; this.f = this.blank(); this.ytId = null; this.error = ''; this.editing = true; }
  edit(s: WebSermon): void {
    this.editId = s.id; this.error = ''; this.editing = true;
    this.f = { youtube_url: s.youtube_url, title: s.title, speaker: s.speaker || '', sermon_date: s.sermon_date, series: s.series || '',
               description: s.description || '', thumbnail_url: s.thumbnail_url || '', teaser_url: s.teaser_url || '', published: s.published !== false };
    this.onLink();
  }
  closeForm(): void { if (!this.saving) this.editing = false; }
  onLink(): void { this.ytId = youtubeId(this.f.youtube_url); }

  async pickImage(ev: Event): Promise<void> {
    const i = ev.target as HTMLInputElement; const file = i.files?.[0]; i.value = ''; if (!file) return;
    this.busy = true; this.error = '';
    try { this.f.thumbnail_url = await this.svc.uploadThumbnail(file); } catch (e: any) { this.error = e?.message || 'Upload failed.'; }
    this.busy = false;
  }
  async pickTeaser(ev: Event): Promise<void> {
    const i = ev.target as HTMLInputElement; const file = i.files?.[0]; i.value = ''; if (!file) return;
    this.busy = true; this.error = '';
    try { this.f.teaser_url = await this.svc.uploadTeaser(file); } catch (e: any) { this.error = e?.message || 'Upload failed.'; }
    this.busy = false;
  }

  async save(): Promise<void> {
    this.saving = true; this.error = '';
    try { await this.svc.save(this.editId, { ...this.f }); this.editing = false; await this.reload(); }
    catch (e: any) { this.error = e?.message || 'Could not save.'; }
    this.saving = false;
  }
  async remove(s: WebSermon): Promise<void> {
    if (!confirm(`Delete “${s.title}”? It will disappear from your website.`)) return;
    try { await this.svc.remove(s.id); await this.reload(); } catch (e: any) { this.error = e?.message || 'Could not delete.'; }
  }
}
