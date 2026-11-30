// src/app/features/sermons/components/sermon-files/sermon-files.ts
// STANDALONE box "Sermon files": slides, PowerPoint, PDF, notes, audio that went with a sermon.
// Everyone in the church can open / download; pastors, admins and the media team can add and remove.
// Use:  <app-sermon-files [sermonId]="sermon.id" [canManage]="canManageSermons"></app-sermon-files>
// Add `SermonFilesComponent` to the `imports` array of SermonsModule (it is standalone, never `declarations`).
import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SupabaseService } from '../../../../core/services/supabase';

interface SFile { id: string; title: string; file_name: string; file_path: string; mime_type: string | null; size_bytes: number | null; created_at: string; }
const BUCKET = 'sermon-files';
const MAX = 50 * 1024 * 1024;

@Component({
  selector: 'app-sermon-files',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <section class="sf">
    <div class="hd"><h3>Sermon files</h3><span class="sub">Slides and notes to read again later</span></div>
    <div class="load" *ngIf="loading">Loading…</div>
    <div class="err" *ngIf="error">{{ error }}</div>
    <div class="ok" *ngIf="notice">{{ notice }}</div>
    <div class="none" *ngIf="!loading && !files.length">{{ canManage ? 'No files yet. Add the slides or notes below.' : 'No files were added to this sermon.' }}</div>

    <div class="row" *ngFor="let f of files">
      <div class="ic" [attr.data-k]="kind(f)">{{ kindLabel(f) }}</div>
      <div class="mid"><b>{{ f.title }}</b><small>{{ f.file_name }}<span *ngIf="f.size_bytes"> · {{ size(f.size_bytes) }}</span> · {{ f.created_at | date:'d MMM y' }}</small></div>
      <div class="acts">
        <button type="button" class="b" (click)="open(f, false)" [disabled]="busyId === f.id">{{ busyId === f.id ? '…' : 'Open' }}</button>
        <button type="button" class="b sec" (click)="open(f, true)" [disabled]="busyId === f.id">Download</button>
        <button type="button" class="b sec red" *ngIf="canManage" (click)="remove(f)" [disabled]="busyId === f.id">Remove</button>
      </div>
    </div>

    <div class="add" *ngIf="canManage">
      <input type="text" [(ngModel)]="title" maxlength="140" placeholder="Name (optional), e.g. Sunday slides">
      <label class="up" [class.dis]="uploading">{{ uploading ? 'Uploading…' : '+ Add file (slides, PDF, notes, audio)' }}
        <input type="file" hidden [disabled]="uploading" multiple
          accept=".pdf,.ppt,.pptx,.pps,.ppsx,.key,.odp,.doc,.docx,.txt,.png,.jpg,.jpeg,.mp3,.m4a,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/*,audio/*"
          (change)="pick($event)">
      </label>
      <small class="hint">Up to 50 MB per file. For a long video, paste the YouTube link in the sermon's video box instead.</small>
    </div>
  </section>
  `,
  styles: [`
    .sf{margin:18px 0;background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:14px 16px;color:#1f2937}
    .hd{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:8px} h3{margin:0;font-size:17px} .sub,.none,.load,.hint{color:#6b7280;font-size:13px}
    .err{background:#fee2e2;color:#991b1b;border-radius:8px;padding:8px 10px;font-size:13.5px;margin:6px 0} .ok{background:#d1fae5;color:#065f46;border-radius:8px;padding:8px 10px;font-size:13.5px;margin:6px 0}
    .row{display:flex;gap:12px;align-items:center;padding:10px 0;border-top:1px solid #eef0f3;flex-wrap:wrap}
    .ic{width:44px;height:44px;border-radius:10px;background:#ede9fe;color:#5b21b6;font-weight:800;font-size:12px;display:flex;align-items:center;justify-content:center;flex:0 0 auto}
    .ic[data-k=ppt]{background:#ffedd5;color:#c2410c} .ic[data-k=pdf]{background:#fee2e2;color:#b91c1c} .ic[data-k=doc]{background:#dbeafe;color:#1d4ed8} .ic[data-k=audio]{background:#d1fae5;color:#047857}
    .mid{flex:1;min-width:150px} .mid b{display:block;word-break:break-word} .mid small{color:#6b7280;font-size:12.5px;word-break:break-all}
    .acts{display:flex;gap:6px;flex-wrap:wrap}
    .b{background:#5b21b6;color:#fff;border:0;border-radius:9px;padding:8px 13px;font-weight:600;font-size:13px;cursor:pointer} .b.sec{background:#fff;color:#374151;border:1px solid #d1d5db} .b.red{color:#b91c1c} .b:disabled{opacity:.5}
    .add{margin-top:12px;border-top:1px dashed #d1d5db;padding-top:12px;display:flex;flex-direction:column;gap:8px}
    .add input[type=text]{border:1px solid #d1d5db;border-radius:8px;padding:9px 10px;font:inherit;width:100%;box-sizing:border-box}
    .up{align-self:flex-start;background:#f5f3ff;color:#5b21b6;border:1px dashed #c4b5fd;border-radius:10px;padding:10px 16px;font-weight:700;cursor:pointer;font-size:13.5px} .up.dis{opacity:.6;cursor:wait}
  `],
})
export class SermonFilesComponent implements OnChanges {
  @Input() sermonId: string | null = null;
  @Input() canManage = false;
  files: SFile[] = []; loading = false; error = ''; notice = ''; title = ''; uploading = false; busyId = '';

  constructor(private supabase: SupabaseService) {}
  ngOnChanges(c: SimpleChanges): void { if (c['sermonId'] && this.sermonId) this.load(); }

  private ext(n: string): string { return (n.split('.').pop() || '').toLowerCase(); }
  kind(f: SFile): string { const e = this.ext(f.file_name); return ['ppt', 'pptx', 'pps', 'ppsx', 'key', 'odp'].includes(e) ? 'ppt' : e === 'pdf' ? 'pdf' : ['doc', 'docx', 'txt'].includes(e) ? 'doc' : ['mp3', 'm4a'].includes(e) ? 'audio' : 'file'; }
  kindLabel(f: SFile): string { const k = this.kind(f); return k === 'ppt' ? 'SLIDES' : k === 'pdf' ? 'PDF' : k === 'doc' ? 'DOC' : k === 'audio' ? 'AUDIO' : (this.ext(f.file_name).toUpperCase().slice(0, 4) || 'FILE'); }
  size(b: number): string { return b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
  private flash(m: string): void { this.notice = m; setTimeout(() => (this.notice = ''), 3500); }

  async load(): Promise<void> {
    if (!this.sermonId) return;
    this.loading = true; this.error = '';
    const { data, error } = await this.supabase.client.rpc('sermon_files_list', { p_sermon_id: this.sermonId });
    if (error) this.error = /sermon_files_list/.test(error.message) ? 'Sermon files are not switched on yet (run sermon_files.sql).' : 'Could not load the files.';
    else this.files = (data as SFile[]) || [];
    this.loading = false;
  }

  async pick(ev: Event): Promise<void> {
    const input = ev.target as HTMLInputElement;
    const picked = Array.from(input.files || []); input.value = '';
    if (!picked.length || !this.sermonId) return;
    this.uploading = true; this.error = '';
    try {
      const { data: u } = await this.supabase.client.auth.getUser();
      const { data: prof } = await this.supabase.client.from('profiles').select('church_id').eq('id', u.user?.id || '').maybeSingle();
      const churchId = (prof as any)?.church_id;
      if (!churchId) throw new Error('Could not find your church. Sign in again.');
      let done = 0;
      for (const file of picked) {
        if (file.size > MAX) { this.error = `"${file.name}" is bigger than 50 MB. Compress it or upload it to YouTube / Google Drive.`; continue; }
        const safe = file.name.replace(/[^\w.\-]+/g, '_').slice(-80);
        const path = `${churchId}/${this.sermonId}/${Date.now().toString(36)}-${safe}`;
        const up = await this.supabase.client.storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined, upsert: false });
        if (up.error) { this.error = /bucket/i.test(up.error.message) ? 'The storage bucket "sermon-files" is missing. Run sermon_files.sql.' : 'Upload failed: ' + up.error.message; continue; }
        const { data, error } = await this.supabase.client.rpc('sermon_file_add', {
          p_sermon_id: this.sermonId, p_title: picked.length === 1 ? this.title : '', p_file_name: file.name, p_file_path: path, p_mime: file.type || null, p_size: file.size });
        if (error || !data?.success) { await this.supabase.client.storage.from(BUCKET).remove([path]); this.error = error?.message || data?.error || 'Could not save the file.'; continue; }
        done++;
      }
      if (done) { this.title = ''; this.flash(done === 1 ? 'File added.' : done + ' files added.'); await this.load(); }
    } catch (e: any) { this.error = e?.message || 'Upload failed.'; }
    this.uploading = false;
  }

  async open(f: SFile, download: boolean): Promise<void> {
    this.busyId = f.id; this.error = '';
    const { data, error } = await this.supabase.client.storage.from(BUCKET).createSignedUrl(f.file_path, 3600, download ? { download: f.file_name } : undefined);
    this.busyId = '';
    if (error || !data?.signedUrl) { this.error = 'Could not open the file. Please try again.'; return; }
    window.open(data.signedUrl, '_blank', 'noopener');
  }

  async remove(f: SFile): Promise<void> {
    if (!confirm(`Remove "${f.title}"? Members will no longer be able to open it.`)) return;
    this.busyId = f.id; this.error = '';
    const { data, error } = await this.supabase.client.rpc('sermon_file_delete', { p_id: f.id });
    if (error || !data?.success) this.error = error?.message || data?.error || 'Could not remove it.';
    else { await this.supabase.client.storage.from(BUCKET).remove([data.file_path]); this.flash('Removed.'); await this.load(); }
    this.busyId = '';
  }
}
