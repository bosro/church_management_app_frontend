// src/app/shared/bulk-upload/bulk-upload-pill.ts
// Small floating progress pill, shown on every page while an upload runs. Put <app-bulk-upload-pill route="/main/members/import"></app-bulk-upload-pill> once in the root template.
import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { BulkUploadService } from '../../core/services/bulk-upload.service';

@Component({
  selector: 'app-bulk-upload-pill',
  standalone: true,
  imports: [CommonModule],
  template: `
  <button type="button" class="pill" *ngIf="(bulk.state$ | async) as s" [hidden]="s.phase === 'idle'" (click)="go()" [attr.aria-label]="'Upload progress ' + s.percent + ' percent'">
    <span class="ring" [style.--p]="s.percent + '%'"></span>
    <span class="t">
      <b>{{ label(s.phase) }}</b>
      <small>{{ s.phase === 'finished' ? s.message : s.percent + '%' }}</small>
    </span>
  </button>`,
  styles: [`
    .pill{position:fixed;left:14px;bottom:14px;z-index:1200;display:flex;gap:10px;align-items:center;background:#111827;color:#fff;border:0;border-radius:999px;padding:8px 16px 8px 10px;box-shadow:0 8px 24px rgba(0,0,0,.25);cursor:pointer;font:inherit;max-width:calc(100vw - 28px)}
    .pill[hidden]{display:none}
    .ring{width:30px;height:30px;border-radius:50%;background:conic-gradient(#a78bfa var(--p,0%),#374151 0);position:relative;flex:0 0 auto}
    .ring:after{content:'';position:absolute;inset:6px;background:#111827;border-radius:50%}
    .t{display:flex;flex-direction:column;text-align:left;line-height:1.2;min-width:0} b{font-size:13px} small{font-size:11.5px;color:#d1d5db;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  `],
})
export class BulkUploadPillComponent {
  @Input() route = '/main/members';
  constructor(public bulk: BulkUploadService, private router: Router) {}
  label(p: string): string {
    return ({ staging: 'Uploading members', processing: 'Adding members', offline: 'Paused, waiting for internet', needs_file: 'Select your file to continue',
      finished: 'Upload finished', error: 'Upload stopped' } as Record<string, string>)[p] || '';
  }
  go(): void { void this.router.navigateByUrl(this.route); }
}
