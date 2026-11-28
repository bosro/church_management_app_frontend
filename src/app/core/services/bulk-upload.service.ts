// src/app/core/services/bulk-upload.service.ts
// Runs bulk uploads in the background of the whole app (it is a singleton, so moving between pages does not stop it).
//   stage  -> sends the rows to the server in small chunks, retrying and waiting for the internet when it drops
//   process-> asks the server to add the rows in small batches; progress comes from the server, so it survives a refresh
// Call `resumeActive()` once when the app starts (see INSTALL.md) so an interrupted upload carries on by itself.
import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { SupabaseService } from './supabase';

export type BulkKind = 'members';
export type BulkRow = Record<string, string>;

export interface BulkJob {
  id: string; kind: BulkKind; status: 'uploading' | 'ready' | 'processing' | 'completed' | 'completed_with_errors' | 'cancelled';
  file_name: string | null; file_size: number | null; expected_rows: number;
  staged: number; pending: number; done: number; failed: number; created_at: string; finished_at: string | null;
}
export interface BulkFailure { row_no: number; payload: BulkRow; error: string; }

export type BulkPhase = 'idle' | 'staging' | 'processing' | 'offline' | 'needs_file' | 'finished' | 'error';
export interface BulkState {
  phase: BulkPhase; job: BulkJob | null; percent: number; message: string; detail: string;
}

const STAGE_CHUNK = 250;
const ACTIVE_KEY = 'bulk_active_job';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

@Injectable({ providedIn: 'root' })
export class BulkUploadService {
  private _state = new BehaviorSubject<BulkState>({ phase: 'idle', job: null, percent: 0, message: '', detail: '' });
  readonly state$ = this._state.asObservable();
  get state(): BulkState { return this._state.value; }

  private rows: BulkRow[] | null = null;      // kept in memory only while the file is still being sent
  private running = false;
  private cancelled = false;
  private batch = 200;                         // adapts to how fast the server answers
  private startedAt = 0;

  constructor(private supabase: SupabaseService) {
    window.addEventListener('online', () => { if (this.state.phase === 'offline') this.set({ detail: 'Back online. Continuing…' }); });
  }

  // ───────────────────────── public ─────────────────────────

  /** Start a new upload (or continue the same file if it was already started). */
  async begin(kind: BulkKind, file: File, rows: BulkRow[], branchId: string | null = null): Promise<void> {
    if (this.running) throw new Error('Another upload is still running. Please wait for it to finish.');
    const res = await this.call<{ resumed: boolean; job: BulkJob }>('bulk_upload_start', {
      p_kind: kind, p_file_name: file.name, p_file_size: file.size, p_expected_rows: rows.length, p_branch_id: branchId });
    this.rows = rows;
    this.remember(res.job.id);
    this.set({ job: res.job, phase: 'staging', message: res.resumed ? 'Continuing your upload…' : 'Starting your upload…', detail: '' });
    void this.run(res.job.id);
  }

  /** Carry on with a job that is already on the server. Call at app start and when the upload page opens. */
  async resumeActive(): Promise<void> {
    if (this.running) return;
    const id = this.recall(); if (!id) return;
    try {
      const { data: sess } = await this.supabase.client.auth.getSession();
      if (!sess?.session) return;
      const job = await this.call<BulkJob | null>('get_bulk_upload_job', { p_job: id });
      if (!job || ['completed', 'completed_with_errors', 'cancelled'].includes(job.status)) {
        if (job) this.set({ phase: 'finished', job, percent: 100, message: this.summary(job), detail: '' });
        this.forget(); return;
      }
      this.set({ job, phase: job.status === 'uploading' ? 'needs_file' : 'processing',
        message: job.status === 'uploading'
          ? `Your upload of ${job.file_name} stopped before all rows were sent. Select the same file again to carry on.`
          : 'Continuing your upload…', detail: '' });
      if (job.status !== 'uploading') void this.run(job.id);
    } catch { /* offline at start: the next visit will try again */ }
  }

  /** The user picked the same file again after a refresh. */
  async continueWithFile(file: File, rows: BulkRow[]): Promise<void> {
    const job = this.state.job; if (!job) return;
    if (file.name !== job.file_name || file.size !== job.file_size || rows.length !== job.expected_rows) {
      throw new Error(`That is not the same file. Please choose "${job.file_name}" again.`);
    }
    this.rows = rows; this.set({ phase: 'staging', message: 'Continuing your upload…', detail: '' });
    void this.run(job.id);
  }

  async cancel(): Promise<void> {
    const job = this.state.job; if (!job) return;
    this.cancelled = true;
    try { await this.call('bulk_upload_cancel', { p_job: job.id }); } catch { /* ignore */ }
    this.forget(); this.rows = null;
    this.set({ phase: 'idle', job: null, percent: 0, message: '', detail: '' });
  }

  /** Re-run only the rows that failed (after the user fixed the cause). */
  async retryFailed(jobId: string): Promise<void> {
    const job = await this.call<BulkJob>('bulk_upload_retry_failed', { p_job: jobId });
    this.remember(job.id); this.set({ job, phase: 'processing', message: 'Retrying the rows that failed…', detail: '' });
    void this.run(job.id);
  }

  /** Correct one failed row, then run it again. */
  async fixRow(jobId: string, rowNo: number, payload: BulkRow): Promise<void> {
    await this.call('bulk_upload_fix_row', { p_job: jobId, p_row: rowNo, p_payload: payload });
    const job = await this.call<BulkJob>('get_bulk_upload_job', { p_job: jobId });
    this.remember(jobId); this.set({ job, phase: 'processing', message: 'Saving your correction…', detail: '' });
    void this.run(jobId);
  }

  failures(jobId: string, limit = 200, offset = 0): Promise<BulkFailure[]> {
    return this.call<BulkFailure[]>('get_bulk_upload_failures', { p_job: jobId, p_limit: limit, p_offset: offset });
  }
  recent(kind: BulkKind = 'members'): Promise<BulkJob[]> { return this.call<BulkJob[]>('list_bulk_upload_jobs', { p_kind: kind, p_limit: 8 }); }

  /** Everything that failed, with the reason, as a CSV the user can fix in Excel and upload again. */
  async failuresCsv(jobId: string): Promise<string> {
    const all: BulkFailure[] = []; let off = 0;
    for (;;) { const page = await this.failures(jobId, 1000, off); all.push(...page); if (page.length < 1000) break; off += 1000; }
    const cols = Array.from(new Set(all.flatMap((f) => Object.keys(f.payload))));
    const esc = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const lines = [['row', ...cols, 'why_it_failed'].map(esc).join(',')];
    for (const f of all) lines.push([f.row_no + 1, ...cols.map((c) => f.payload[c] ?? ''), f.error].map(esc).join(','));
    return lines.join('\n');
  }

  /** Show an earlier finished job (e.g. to review its failed rows). */
  showFinished(job: BulkJob): void {
    this.set({ phase: 'finished', job, percent: 100, message: this.summary(job), detail: '' });
  }
  /** Keep waiting for the file, but show why the chosen one was refused. */
  needFile(message: string): void { this.set({ phase: 'needs_file', message }); }

  dismiss(): void { this.forget(); this.rows = null; this.set({ phase: 'idle', job: null, percent: 0, message: '', detail: '' }); }

  // ───────────────────────── engine ─────────────────────────

  private async run(jobId: string): Promise<void> {
    if (this.running) return;
    this.running = true; this.cancelled = false; this.startedAt = Date.now();
    try {
      let job = await this.call<BulkJob>('get_bulk_upload_job', { p_job: jobId });

      // 1) STAGE: send the rows we have not sent yet
      if (job.status === 'uploading') {
        if (!this.rows) { this.set({ job, phase: 'needs_file', message: `Select "${job.file_name}" again to carry on.`, detail: '' }); return; }
        let next = job.staged + 1;                                   // chunks are saved whole and in order, so this is exact
        while (next <= job.expected_rows && !this.cancelled) {
          const chunk = this.rows.slice(next - 1, next - 1 + STAGE_CHUNK);
          job = await this.call<BulkJob>('bulk_upload_add_rows', { p_job: jobId, p_start: next, p_rows: chunk });
          next += chunk.length;
          this.set({ job, phase: 'staging', percent: Math.round((job.staged / job.expected_rows) * 30),
            message: 'Uploading your file…', detail: `${job.staged.toLocaleString()} of ${job.expected_rows.toLocaleString()} rows sent` });
        }
        if (this.cancelled) return;
        job = await this.call<BulkJob>('bulk_upload_finish_staging', { p_job: jobId });
        this.rows = null;                                            // from here on the server has everything
      }

      // 2) PROCESS: the server adds the rows in batches
      while (!this.cancelled && job.pending > 0) {
        const t0 = Date.now();
        let res: { processed: number; job: BulkJob };
        try { res = await this.call('bulk_upload_process', { p_job: jobId, p_batch: this.batch }); }
        catch (e: any) {
          if (/timeout/i.test(String(e?.message)) && this.batch > 25) { this.batch = Math.max(25, Math.floor(this.batch / 2)); continue; }
          throw e;
        }
        job = res.job;
        const took = Date.now() - t0;                                // adapt the batch size to the server's speed
        if (took < 1500 && this.batch < 400) this.batch = Math.min(400, this.batch + 50);
        else if (took > 5000 && this.batch > 50) this.batch = Math.max(50, this.batch - 50);
        const handled = job.done + job.failed;
        this.set({ job, phase: 'processing', percent: 30 + Math.round((handled / Math.max(1, job.expected_rows)) * 70),
          message: this.processingMessage(job), detail: `${handled.toLocaleString()} of ${job.expected_rows.toLocaleString()} rows handled` +
            (job.failed ? ` · ${job.failed.toLocaleString()} need attention` : '') });
        if (res.processed === 0) await sleep(500);
      }
      if (this.cancelled) return;

      job = await this.call<BulkJob>('get_bulk_upload_job', { p_job: jobId });
      this.set({ job, phase: 'finished', percent: 100, message: this.summary(job), detail: '' });
      this.forget();
    } catch (e: any) {
      this.set({ phase: 'error', message: e?.message || 'The upload stopped. Your progress is saved. Open this page again to carry on.', detail: '' });
    } finally { this.running = false; }
  }

  private processingMessage(job: BulkJob): string {
    const secs = (Date.now() - this.startedAt) / 1000;
    if (secs < 20) return 'Adding members…';
    if (secs < 60) return 'Still uploading. Please wait.';
    return 'Still working. This is a big file. You can open other pages; it keeps going in the background.';
  }
  private summary(j: BulkJob): string {
    if (j.status === 'cancelled') return 'Upload cancelled.';
    if (j.failed > 0) return `${j.done.toLocaleString()} added. ${j.failed.toLocaleString()} could not be added.`;
    return `All ${j.done.toLocaleString()} rows were added.`;
  }

  /** Server call that waits out a lost connection instead of failing. */
  private async call<T = any>(fn: string, args: Record<string, unknown>): Promise<T> {
    let attempt = 0;
    for (;;) {
      if (this.cancelled && fn !== 'bulk_upload_cancel') throw new Error('cancelled');
      if (!navigator.onLine) await this.waitOnline();
      try {
        const { data, error } = await this.supabase.client.rpc(fn, args);
        if (error) {
          const net = /fetch|network|failed to|load failed|timeout|503|502|504/i.test(error.message || '');
          if (net && attempt < 60) { attempt++; await this.goOffline(attempt); continue; }
          throw new Error(error.message);
        }
        if (this.state.phase === 'offline') this.set({ phase: this.rows ? 'staging' : 'processing', detail: '' });
        return data as T;
      } catch (e: any) {
        if (e instanceof TypeError || /fetch|network|load failed/i.test(String(e?.message))) { attempt++; await this.goOffline(attempt); continue; }
        throw e;
      }
    }
  }
  private async goOffline(attempt: number): Promise<void> {
    this.set({ phase: 'offline', message: 'No internet connection. Your upload is paused.',
      detail: 'Do not worry, your progress is saved. It will carry on by itself when the connection is back.' });
    if (!navigator.onLine) await this.waitOnline(); else await sleep(Math.min(15000, 1000 * attempt));
  }
  private waitOnline(): Promise<void> {
    return new Promise((res) => { if (navigator.onLine) return res(); const f = () => { window.removeEventListener('online', f); res(); }; window.addEventListener('online', f); });
  }

  private set(p: Partial<BulkState>): void { this._state.next({ ...this._state.value, ...p }); }
  private remember(id: string): void { try { localStorage.setItem(ACTIVE_KEY, id); } catch { /* private mode */ } }
  private recall(): string | null { try { return localStorage.getItem(ACTIVE_KEY); } catch { return null; } }
  private forget(): void { try { localStorage.removeItem(ACTIVE_KEY); } catch { /* ignore */ } }
}
