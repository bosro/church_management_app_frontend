// src/app/shared/bulk-upload/member-bulk-upload.ts
// STANDALONE component: pick a CSV (or Excel via the `parser` input) -> check the columns -> upload with live progress.
// Drop it into your members upload page:  <app-member-bulk-upload [branchId]="branchId"></app-member-bulk-upload>
import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { BulkFailure, BulkJob, BulkRow, BulkState, BulkUploadService } from '../../core/services/bulk-upload.service';

const FIELDS: { key: string; label: string; aliases: string[] }[] = [
  { key: 'first_name', label: 'First name', aliases: ['first name', 'firstname', 'first', 'given name', 'forename'] },
  { key: 'last_name', label: 'Last name', aliases: ['last name', 'lastname', 'surname', 'last', 'family name'] },
  { key: 'full_name', label: 'Full name (will be split)', aliases: ['full name', 'fullname', 'name', 'member name', 'names'] },
  { key: 'phone', label: 'Phone', aliases: ['phone', 'phone number', 'mobile', 'mobile number', 'contact', 'telephone', 'tel', 'whatsapp', 'phone no', 'phone_number'] },
  { key: 'email', label: 'Email', aliases: ['email', 'e-mail', 'email address', 'mail'] },
  { key: 'gender', label: 'Gender', aliases: ['gender', 'sex'] },
  { key: 'date_of_birth', label: 'Date of birth', aliases: ['date of birth', 'dob', 'birthday', 'birth date', 'date_of_birth', 'birthdate'] },
  { key: 'address', label: 'Address', aliases: ['address', 'residence', 'location', 'home address'] },
  { key: 'occupation', label: 'Occupation', aliases: ['occupation', 'job', 'profession', 'work'] },
  { key: 'marital_status', label: 'Marital status', aliases: ['marital status', 'marital', 'marital_status'] },
  { key: 'membership_status', label: 'Membership status', aliases: ['membership status', 'status', 'membership_status'] },
  { key: 'join_date', label: 'Join date', aliases: ['join date', 'date joined', 'joined', 'join_date', 'membership date'] },
];

/** Small, safe CSV reader (quotes, commas inside quotes, ; or tab separators, Excel's BOM). */
export function parseCsv(text: string): string[][] {
  text = text.replace(/^﻿/, '');
  const head = text.split(/\r?\n/, 1)[0] || '';
  const sep = [',', ';', '\t'].map((s) => [s, head.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const out: string[][] = []; let row: string[] = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((x) => x.trim() !== '')) out.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some((x) => x.trim() !== '')) out.push(row);
  return out;
}

@Component({
  selector: 'app-member-bulk-upload',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div class="bu">
    <!-- ───────── live progress (also shown after a refresh) ───────── -->
    <section class="card" *ngIf="st.phase !== 'idle'">
      <div class="top">
        <strong>{{ st.job?.file_name || 'Upload' }}</strong>
        <span class="chip" [ngClass]="st.phase">{{ phaseLabel() }}</span>
      </div>

      <ng-container *ngIf="st.phase === 'staging' || st.phase === 'processing' || st.phase === 'offline'">
        <div class="bar" role="progressbar" [attr.aria-valuenow]="st.percent" aria-valuemin="0" aria-valuemax="100"><i [style.width.%]="st.percent"></i></div>
        <div class="pct">{{ st.percent }}%</div>
        <p class="msg">{{ st.message }}</p>
        <p class="muted">{{ st.detail }}</p>
        <p class="muted" *ngIf="st.phase !== 'offline'">You can use other pages while this runs. It keeps going, and if you close the browser it carries on when you come back.</p>
        <button type="button" class="b sec" (click)="cancel()">Cancel upload</button>
      </ng-container>

      <ng-container *ngIf="st.phase === 'needs_file'">
        <p class="msg">{{ st.message }}</p>
        <label class="b">Choose the same file<input type="file" accept=".csv,.txt,.xlsx,.xls" hidden (change)="pickResume($event)"></label>
        <button type="button" class="b sec" (click)="cancel()">Cancel this upload</button>
      </ng-container>

      <ng-container *ngIf="st.phase === 'error'">
        <p class="err">{{ st.message }}</p>
        <button type="button" class="b" (click)="resume()">Try again</button>
        <button type="button" class="b sec" (click)="bulk.dismiss()">Close</button>
      </ng-container>

      <ng-container *ngIf="st.phase === 'finished' && st.job">
        <div class="bar done"><i style="width:100%"></i></div>
        <p class="msg ok">{{ st.message }}</p>
        <div class="sum">
          <div><b>{{ st.job.done }}</b><span>added</span></div>
          <div><b>{{ st.job.failed }}</b><span>need attention</span></div>
          <div><b>{{ st.job.expected_rows }}</b><span>in your file</span></div>
        </div>

        <ng-container *ngIf="st.job.failed > 0">
          <h4>Rows that could not be added</h4>
          <p class="muted">Fix the reason below and press "Save and retry" on a row, or download them all, fix them in Excel and retry. Rows that already worked are never added twice.</p>
          <div class="scroll">
            <table>
              <thead><tr><th>Row</th><th>First name</th><th>Last name</th><th>Phone</th><th>Email</th><th>Why</th><th></th></tr></thead>
              <tbody>
                <tr *ngFor="let f of fails">
                  <td>{{ f.row_no + 1 }}</td>
                  <td><input [(ngModel)]="f.payload['first_name']" [name]="'fn' + f.row_no"></td>
                  <td><input [(ngModel)]="f.payload['last_name']" [name]="'ln' + f.row_no"></td>
                  <td><input [(ngModel)]="f.payload['phone']" [name]="'ph' + f.row_no"></td>
                  <td><input [(ngModel)]="f.payload['email']" [name]="'em' + f.row_no"></td>
                  <td class="why">{{ f.error }}</td>
                  <td><button type="button" class="b sm" (click)="saveRetry(f)">Save and retry</button></td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="muted" *ngIf="st.job.failed > fails.length">Showing the first {{ fails.length }}. Download the file for the full list.</p>
          <div class="acts">
            <button type="button" class="b" (click)="retryAll()">Retry all failed rows</button>
            <button type="button" class="b sec" (click)="downloadFails()">Download failed rows (CSV)</button>
          </div>
        </ng-container>
        <div class="acts"><button type="button" class="b sec" (click)="bulk.dismiss()">Done</button></div>
      </ng-container>
    </section>

    <!-- ───────── pick + check the file ───────── -->
    <section class="card" *ngIf="st.phase === 'idle'">
      <h3>Upload members</h3>
      <p class="muted">Use a CSV file (in Excel: File → Save As → CSV). Big files are fine: they are sent in small pieces and you can leave the page.</p>
      <div class="acts">
        <label class="b">Choose file<input type="file" accept=".csv,.txt,.xlsx,.xls" hidden (change)="pick($event)"></label>
        <button type="button" class="b sec" (click)="template()">Download template</button>
      </div>
      <p class="err" *ngIf="error">{{ error }}</p>

      <ng-container *ngIf="rows.length">
        <h4>{{ fileName }} · {{ rows.length.toLocaleString() }} rows</h4>
        <p class="muted">Check that each column of your file matches the right field. Anything set to "Skip" is ignored.</p>
        <div class="map">
          <div *ngFor="let h of headers; let i = index" class="mrow">
            <span class="h" [title]="h">{{ h }}</span>
            <select [ngModel]="mapping[i]" (ngModelChange)="mapping[i] = $event" [name]="'m' + i">
              <option value="">Skip</option>
              <option *ngFor="let f of fields" [value]="f.key">{{ f.label }}</option>
            </select>
          </div>
        </div>
        <div class="scroll"><table>
          <thead><tr><th *ngFor="let h of headers">{{ h }}</th></tr></thead>
          <tbody><tr *ngFor="let r of preview"><td *ngFor="let c of r">{{ c }}</td></tr></tbody>
        </table></div>
        <p class="err" *ngIf="mapError()">{{ mapError() }}</p>
        <div class="acts"><button type="button" class="b" [disabled]="!!mapError() || starting" (click)="start()">{{ starting ? 'Starting…' : 'Upload ' + rows.length.toLocaleString() + ' members' }}</button>
          <button type="button" class="b sec" (click)="reset()">Choose a different file</button></div>
      </ng-container>
    </section>

    <section class="card" *ngIf="st.phase === 'idle' && recentJobs.length">
      <h4>Recent uploads</h4>
      <div class="rec" *ngFor="let j of recentJobs">
        <div><b>{{ j.file_name }}</b><div class="muted">{{ j.created_at | date:'d MMM y, h:mm a' }}</div></div>
        <div class="muted">{{ j.done }} added<span *ngIf="j.failed"> · {{ j.failed }} failed</span></div>
        <button type="button" class="b sec sm" *ngIf="j.failed" (click)="openJob(j)">Review failed</button>
      </div>
    </section>
  </div>
  `,
  styles: [`
    .bu{max-width:900px;margin:0 auto;padding:16px;box-sizing:border-box}
    .card{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:16px;margin-bottom:14px}
    h3{margin:0 0 6px;font-size:18px} h4{margin:16px 0 6px;font-size:15px}
    .muted{color:#6b7280;font-size:13px;margin:6px 0} .msg{font-size:15px;margin:8px 0;color:#111827} .ok{color:#065f46;font-weight:600}
    .err{background:#fee2e2;color:#991b1b;padding:9px 12px;border-radius:8px;font-size:14px;margin:10px 0}
    .top{display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap}
    .chip{padding:3px 10px;border-radius:999px;font-size:12px;font-weight:700;background:#ede9fe;color:#5b21b6}
    .chip.offline{background:#fef3c7;color:#92400e} .chip.finished{background:#d1fae5;color:#065f46} .chip.error{background:#fee2e2;color:#991b1b}
    .bar{height:12px;background:#f3f4f6;border-radius:999px;overflow:hidden;margin-top:14px}
    .bar i{display:block;height:100%;background:linear-gradient(90deg,#7c3aed,#5b2bb5);border-radius:999px;transition:width .4s ease}
    .bar.done i{background:#10b981} .pct{text-align:right;font-size:12px;color:#6b7280;margin-top:3px}
    .acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
    .b{display:inline-block;background:#5b2bb5;color:#fff;border:0;border-radius:8px;padding:10px 16px;font-weight:600;font-size:14px;cursor:pointer;font-family:inherit}
    .b.sec{background:#fff;color:#374151;border:1px solid #d1d5db} .b.sm{padding:6px 10px;font-size:12px} .b:disabled{opacity:.5;cursor:not-allowed}
    .sum{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:12px 0}
    .sum div{background:#f9fafb;border-radius:10px;padding:10px;text-align:center} .sum b{display:block;font-size:20px} .sum span{font-size:12px;color:#6b7280}
    .map{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px;margin:10px 0}
    .mrow{display:flex;flex-direction:column;gap:3px;min-width:0} .h{font-size:12px;font-weight:700;color:#374151;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    select,input{border:1px solid #d1d5db;border-radius:8px;padding:7px 8px;font:inherit;font-size:13px;background:#fff;box-sizing:border-box;width:100%;min-width:0}
    .scroll{overflow-x:auto;-webkit-overflow-scrolling:touch;border:1px solid #eef0f3;border-radius:10px;margin-top:8px}
    table{border-collapse:collapse;width:100%;font-size:13px} th{background:#f9fafb;text-align:left;padding:7px 9px;white-space:nowrap;color:#6b7280}
    td{padding:6px 9px;border-top:1px solid #f1f5f9;white-space:nowrap} td input{min-width:110px} .why{white-space:normal;min-width:170px;color:#991b1b;font-size:12.5px}
    .rec{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:8px 0;border-top:1px solid #f1f5f9}
  `],
})
export class MemberBulkUploadComponent implements OnInit, OnDestroy {
  @Input() branchId: string | null = null;
  /** Optional: pass your existing Excel reader here: (file) => rows as arrays (first row = headers). */
  @Input() parser: ((f: File) => Promise<string[][]>) | null = null;
  @Output() finished = new EventEmitter<BulkJob>();

  fields = FIELDS;
  st: BulkState = { phase: 'idle', job: null, percent: 0, message: '', detail: '' };
  headers: string[] = []; mapping: string[] = []; rows: string[][] = []; preview: string[][] = [];
  fileName = ''; file: File | null = null; error = ''; starting = false;
  fails: BulkFailure[] = []; recentJobs: BulkJob[] = [];
  private sub?: Subscription; private lastPhase = '';

  constructor(public bulk: BulkUploadService) {}

  ngOnInit(): void {
    this.sub = this.bulk.state$.subscribe((s) => {
      this.st = s;
      if (s.phase === 'finished' && s.job && this.lastPhase !== 'finished') { this.loadFails(); this.finished.emit(s.job); }
      if (s.phase === 'idle') this.loadRecent();
      this.lastPhase = s.phase;
    });
    void this.bulk.resumeActive();
    this.loadRecent();
  }
  ngOnDestroy(): void { this.sub?.unsubscribe(); }   // leaving the page does NOT stop the upload (the service keeps running)

  phaseLabel(): string {
    return ({ staging: 'Uploading', processing: 'Adding members', offline: 'Paused: no internet', needs_file: 'Needs your file',
      finished: 'Finished', error: 'Stopped', idle: '' } as Record<string, string>)[this.st.phase] || '';
  }

  // ── choose + check ──
  async pick(ev: Event): Promise<void> {
    const input = ev.target as HTMLInputElement; const f = input.files?.[0]; input.value = '';
    if (!f) return;
    this.error = '';
    try {
      const grid = await this.read(f);
      if (grid.length < 2) throw new Error('The file has no member rows. The first row must be the column names.');
      if (grid.length - 1 > 20000) throw new Error('This file has more than 20,000 rows. Please split it into two files.');
      this.file = f; this.fileName = f.name;
      this.headers = grid[0].map((h, i) => (h || '').trim() || 'Column ' + (i + 1));
      this.rows = grid.slice(1);
      this.preview = this.rows.slice(0, 4);
      this.mapping = this.headers.map((h) => this.guess(h));
    } catch (e: any) { this.error = e?.message || 'Could not read that file.'; this.rows = []; }
  }
  private async read(f: File): Promise<string[][]> {
    if (/\.(xlsx|xls)$/i.test(f.name)) {
      if (!this.parser) throw new Error('For Excel files, please save the sheet as CSV first (File → Save As → CSV).');
      return this.parser(f);
    }
    return parseCsv(await f.text());
  }
  private guess(h: string): string {
    const n = h.toLowerCase().replace(/[_\-]+/g, ' ').replace(/\s+/g, ' ').trim();
    return FIELDS.find((f) => f.aliases.includes(n) || f.key.replace(/_/g, ' ') === n)?.key || '';
  }
  mapError(): string {
    const m = new Set(this.mapping);
    if (!(m.has('first_name') && m.has('last_name')) && !m.has('full_name')) return 'Match a column to "First name" and "Last name" (or to "Full name").';
    return '';
  }
  reset(): void { this.rows = []; this.headers = []; this.file = null; this.error = ''; }

  template(): void {
    const csv = 'first_name,last_name,phone,email,gender,date_of_birth,address\nKwame,Mensah,0244123456,kwame@example.com,male,1990-05-14,Accra\n';
    this.download('members-template.csv', csv);
  }

  // ── start / resume ──
  private toObjects(grid: string[][]): BulkRow[] {
    return grid.map((r) => {
      const o: BulkRow = {};
      this.mapping.forEach((k, i) => { if (k && (r[i] ?? '').trim() !== '') o[k] = String(r[i]).trim(); });
      return o;
    });
  }
  async start(): Promise<void> {
    if (!this.file || this.mapError()) return;
    this.starting = true; this.error = '';
    try { await this.bulk.begin('members', this.file, this.toObjects(this.rows), this.branchId); this.reset(); }
    catch (e: any) { this.error = e?.message || 'Could not start the upload.'; }
    this.starting = false;
  }
  /** After a refresh the file is gone from memory, so the user selects it again; we map columns the same automatic way. */
  async pickResume(ev: Event): Promise<void> {
    const input = ev.target as HTMLInputElement; const f = input.files?.[0]; input.value = '';
    if (!f) return;
    try {
      const grid = await this.read(f);
      const headers = grid[0].map((h) => (h || '').trim());
      this.mapping = headers.map((h) => this.guess(h));
      await this.bulk.continueWithFile(f, this.toObjects(grid.slice(1)));
    } catch (e: any) { this.error = e?.message || 'Could not continue.'; this.bulk.needFile(this.error); }
  }
  resume(): void { void this.bulk.resumeActive(); }
  cancel(): void { if (confirm('Stop this upload? Rows already added stay in your member list.')) void this.bulk.cancel(); }

  // ── failures ──
  async loadFails(): Promise<void> { const j = this.st.job; if (j && j.failed > 0) this.fails = await this.bulk.failures(j.id, 100); else this.fails = []; }
  async openJob(j: BulkJob): Promise<void> {
    this.fails = await this.bulk.failures(j.id, 100);
    this.bulk.showFinished(j);
  }
  async saveRetry(f: BulkFailure): Promise<void> { const j = this.st.job; if (j) { await this.bulk.fixRow(j.id, f.row_no, f.payload); } }
  async retryAll(): Promise<void> { const j = this.st.job; if (j) await this.bulk.retryFailed(j.id); }
  async downloadFails(): Promise<void> { const j = this.st.job; if (j) this.download('failed-rows.csv', await this.bulk.failuresCsv(j.id)); }
  async loadRecent(): Promise<void> { try { this.recentJobs = (await this.bulk.recent('members')).filter((j) => j.status !== 'cancelled'); } catch { this.recentJobs = []; } }

  private download(name: string, text: string): void {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
}
