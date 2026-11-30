// src/app/features/sermons/components/media-upload/media-upload.ts
// STANDALONE "Upload a file instead" button for the link boxes on the sermon forms (notes, audio, thumbnail).
// The file is saved in Supabase Storage (public bucket 'sermon-media') and its web address is handed back, so the existing URL box is filled in for you.
// Use:  <app-media-upload kind="notes" (uploaded)="sermonForm.patchValue({ notes_url: $event })"></app-media-upload>
//       kind: "notes" (PDF, Word, PowerPoint) | "audio" | "image" | "video"
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SupabaseService } from '../../../../core/services/supabase';
import { AuthService } from '../../../../core/services/auth';

const KINDS: Record<string, { accept: string; label: string }> = {
  notes: { accept: '.pdf,.doc,.docx,.ppt,.pptx,.pps,.ppsx,.txt,.odp', label: 'Upload a PDF, Word or PowerPoint file' },
  audio: { accept: '.mp3,.m4a,.wav,audio/*', label: 'Upload an audio file' },
  image: { accept: 'image/png,image/jpeg,image/webp', label: 'Upload an image' },
  video: { accept: '.mp4,.webm,video/mp4,video/webm', label: 'Upload a short video' },
};

@Component({
  selector: 'app-media-upload',
  standalone: true,
  imports: [CommonModule],
  template: `
  <div class="mu">
    <label class="up" [class.dis]="busy">{{ busy ? 'Uploading… ' + pct + '' : cfg.label }}
      <input type="file" hidden [accept]="cfg.accept" [disabled]="busy" (change)="pick($event)">
    </label>
    <span class="name" *ngIf="name && !busy && !error">✓ {{ name }} uploaded. The link above is filled in.</span>
    <span class="err" *ngIf="error">{{ error }}</span>
  </div>
  `,
  styles: [`
    .mu{margin-top:6px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
    .up{display:inline-block;background:#f5f3ff;color:#5b21b6;border:1px dashed #c4b5fd;border-radius:10px;padding:8px 14px;font-weight:700;font-size:13px;cursor:pointer} .up.dis{opacity:.6;cursor:wait}
    .name{color:#047857;font-size:13px} .err{color:#b91c1c;font-size:13px}
  `],
})
export class MediaUploadComponent {
  @Input() kind: 'notes' | 'audio' | 'image' | 'video' = 'notes';
  @Input() maxMb = 50;
  @Output() uploaded = new EventEmitter<string>();
  busy = false; pct = ''; name = ''; error = '';
  constructor(private supabase: SupabaseService, private auth: AuthService) {}
  get cfg() { return KINDS[this.kind] || KINDS['notes']; }

  async pick(ev: Event): Promise<void> {
    const input = ev.target as HTMLInputElement; const file = input.files?.[0]; input.value = '';
    if (!file) return;
    this.error = ''; this.name = '';
    if (file.size > this.maxMb * 1024 * 1024) { this.error = `That file is bigger than ${this.maxMb} MB. Compress it, or upload it to YouTube / Google Drive and paste the link.`; return; }
    const churchId = this.auth.getChurchId();
    if (!churchId) { this.error = 'Please sign in again.'; return; }
    this.busy = true;
    const safe = file.name.replace(/[^\w.\-]+/g, '_').slice(-80);
    const path = `${churchId}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}-${safe}`;
    const up = await this.supabase.client.storage.from('sermon-media').upload(path, file, { contentType: file.type || undefined, upsert: false });
    this.busy = false;
    if (up.error) { this.error = /bucket/i.test(up.error.message) ? 'Uploads are not switched on yet (run sermon_media.sql).' : 'Upload failed: ' + up.error.message; return; }
    const { data } = this.supabase.client.storage.from('sermon-media').getPublicUrl(path);
    this.name = file.name; this.uploaded.emit(data.publicUrl);
  }
}
