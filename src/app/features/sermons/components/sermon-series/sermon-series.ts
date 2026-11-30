// src/app/features/sermons/components/sermon-series/sermon-series.ts
// STANDALONE page "Manage series". The "Manage Series" button went to /main/sermons/series, but no page or route existed, so the
// sermon-detail page took the word "series" as a sermon id (the uuid error). This is that page.
// Route: in sermons-routing.module.ts, ABOVE the ':id' route (same place as 'create'):
//   { path: 'series', loadComponent: () => import('./components/sermon-series/sermon-series').then(m => m.SermonSeriesComponent),
//     canActivate: [PermissionGuard], data: { title: 'Sermon Series', permission: 'sermons.view', roles: SERMONS_MANAGE_ROLES } },
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PageShellComponent } from '../../../../shared/page-shell/page-shell';
import { SermonsService } from '../../services/sermons';
import { SermonSeries } from '../../../../models/sermon.model';
import { MediaUploadComponent } from '../media-upload/media-upload';

@Component({
  selector: 'app-sermon-series',
  standalone: true,
  imports: [CommonModule, FormsModule, PageShellComponent, MediaUploadComponent],
  template: `
  <app-page-shell>
  <div class="ss">
    <button type="button" class="b sec back" (click)="back()">← Back to sermons</button>
    <div class="top"><div><h1>Sermon series</h1><p class="sub">Group sermons into a series (for example “Faith that works”). Pick the series when you upload a sermon.</p></div>
      <button type="button" class="b" (click)="openNew()" *ngIf="canManage">+ New series</button></div>

    <div class="ok" *ngIf="notice">{{ notice }}</div>
    <div class="err" *ngIf="error">{{ error }}</div>
    <div class="empty" *ngIf="loading">Loading…</div>
    <div class="empty" *ngIf="!loading && !list.length && !error">No series yet.</div>

    <div class="item" *ngFor="let s of list">
      <div class="th"><img *ngIf="s.thumbnail_url" [src]="s.thumbnail_url" alt=""><span *ngIf="!s.thumbnail_url">📖</span></div>
      <div class="info"><b>{{ s.name }}</b><small *ngIf="s.description">{{ s.description }}</small>
        <small>{{ s.sermon_count || 0 }} sermon{{ s.sermon_count === 1 ? '' : 's' }}<span *ngIf="s.start_date"> · from {{ s.start_date | date:'d MMM y' }}</span><span *ngIf="s.end_date"> to {{ s.end_date | date:'d MMM y' }}</span></small></div>
      <div class="acts" *ngIf="canManage"><button type="button" class="b sec" (click)="edit(s)">Edit</button><button type="button" class="b sec red" (click)="remove(s)">Delete</button></div>
    </div>

    <div class="shade" *ngIf="f" (click)="close()"></div>
    <div class="modal" *ngIf="f" role="dialog" aria-modal="true">
      <h2>{{ editId ? 'Edit series' : 'New series' }}</h2>
      <label>Name</label><input [(ngModel)]="f.name" maxlength="120" placeholder="e.g. Faith that works">
      <label>Description (optional)</label><textarea rows="2" [(ngModel)]="f.description" maxlength="500"></textarea>
      <div class="two"><div><label>Start date</label><input type="date" [(ngModel)]="f.start_date"></div><div><label>End date</label><input type="date" [(ngModel)]="f.end_date"></div></div>
      <label>Cover image link (optional)</label><input [(ngModel)]="f.thumbnail_url" placeholder="https://…">
      <app-media-upload kind="image" (uploaded)="f.thumbnail_url = $event"></app-media-upload>
      <div class="err" *ngIf="formError">{{ formError }}</div>
      <div class="actions"><button type="button" class="b sec" (click)="close()" [disabled]="saving">Cancel</button><button type="button" class="b" (click)="save()" [disabled]="saving || f.name.trim().length < 2">{{ saving ? 'Saving…' : 'Save' }}</button></div>
    </div>
  </div>
  </app-page-shell>
  `,
  styles: [`
    .ss{padding:20px;max-width:860px;margin:0 auto;color:#1f2937;box-sizing:border-box}
    .top{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:12px 0} h1{margin:0 0 4px;font-size:22px} .sub,.empty,small{color:#6b7280;font-size:13px;margin:0} small{display:block;margin-top:2px}
    .b{background:#5b21b6;color:#fff;border:0;border-radius:10px;padding:9px 15px;font-weight:600;cursor:pointer;font-size:13.5px} .b.sec{background:#fff;color:#374151;border:1px solid #d1d5db} .b.red{color:#b91c1c} .b:disabled{opacity:.5} .back{margin-bottom:4px}
    .ok{background:#d1fae5;color:#065f46;padding:9px 12px;border-radius:8px;margin-bottom:10px} .err{background:#fee2e2;color:#991b1b;padding:9px 12px;border-radius:8px;margin:8px 0;font-size:14px} .empty{padding:28px;text-align:center}
    .item{display:flex;gap:14px;align-items:center;background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:10px;margin-bottom:10px;flex-wrap:wrap}
    .th{width:84px;aspect-ratio:16/9;background:#ede9fe;border-radius:8px;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:22px;flex:0 0 auto} .th img{width:100%;height:100%;object-fit:cover}
    .info{flex:1;min-width:180px} .acts{display:flex;gap:6px}
    .shade{position:fixed;inset:0;background:rgba(17,24,39,.5);z-index:900}
    .modal{position:fixed;z-index:901;left:50%;top:50%;transform:translate(-50%,-50%);width:min(520px,calc(100% - 24px));max-height:calc(100vh - 24px);overflow-y:auto;background:#fff;border-radius:16px;padding:18px;box-sizing:border-box}
    .modal h2{margin:0 0 4px;font-size:19px} label{display:block;font-size:13px;font-weight:600;margin:12px 0 4px}
    input,textarea{width:100%;box-sizing:border-box;border:1px solid #d1d5db;border-radius:8px;padding:9px 10px;font:inherit;background:#fff}
    .two{display:grid;grid-template-columns:1fr 1fr;gap:12px} .actions{display:flex;gap:8px;justify-content:flex-end;margin-top:14px}
  `],
})
export class SermonSeriesComponent implements OnInit {
  list: SermonSeries[] = []; loading = true; error = ''; notice = '';
  f: { name: string; description: string; start_date: string; end_date: string; thumbnail_url: string } | null = null;
  editId: string | null = null; formError = ''; saving = false;

  constructor(private sermons: SermonsService, private router: Router) {}
  get canManage(): boolean { return this.sermons.canManageSeries(); }
  ngOnInit(): void { this.reload(); }
  back(): void { this.router.navigate(['main/sermons']); }
  private flash(m: string): void { this.notice = m; setTimeout(() => (this.notice = ''), 3500); }

  async reload(): Promise<void> {
    this.loading = true; this.error = '';
    try { this.list = await firstValueFrom(this.sermons.getSermonSeries()); } catch (e: any) { this.error = e?.message || 'Could not load the series.'; }
    this.loading = false;
  }
  openNew(): void { this.editId = null; this.formError = ''; this.f = { name: '', description: '', start_date: '', end_date: '', thumbnail_url: '' }; }
  edit(s: SermonSeries): void { this.editId = s.id; this.formError = ''; this.f = { name: s.name, description: s.description || '', start_date: s.start_date || '', end_date: s.end_date || '', thumbnail_url: s.thumbnail_url || '' }; }
  close(): void { if (!this.saving) this.f = null; }

  async save(): Promise<void> {
    if (!this.f || this.saving) return;
    this.saving = true; this.formError = '';
    const body: any = { name: this.f.name.trim(), description: this.f.description.trim() || undefined, start_date: this.f.start_date || undefined, end_date: this.f.end_date || undefined, thumbnail_url: this.f.thumbnail_url.trim() || undefined };
    try {
      if (this.editId) await firstValueFrom(this.sermons.updateSermonSeries(this.editId, body));
      else await firstValueFrom(this.sermons.createSermonSeries(body));
      this.f = null; this.flash('Saved.'); await this.reload();
    } catch (e: any) { this.formError = e?.message || 'Could not save.'; }
    this.saving = false;
  }
  async remove(s: SermonSeries): Promise<void> {
    if (!confirm(`Delete the series "${s.name}"?`)) return;
    try { await firstValueFrom(this.sermons.deleteSermonSeries(s.id)); this.flash('Deleted.'); await this.reload(); } catch (e: any) { this.error = e?.message || 'Could not delete.'; }
  }
}
