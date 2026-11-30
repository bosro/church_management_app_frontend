// src/app/features/members/components/import-members/import-fix-rows.ts
// STANDALONE box shown under the import errors: fix the rows that failed (missing name, bad email, bad date...) right here and
// save them one by one or all together, without importing the whole file again. Rows that failed only because the member already
// exists are not shown (nothing to fix).
// Use (import-members.html, inside the results section, after the error-details block):
//   <app-import-fix-rows *ngIf="selectedFile && importResults && importResults.errors.length"
//        [file]="selectedFile" [errors]="importResults.errors" (rowSaved)="onRowSaved($event)"></app-import-fix-rows>
// (show it with: *ngIf="selectedFile && importResults && (importResults.errors.length || fixTouched)")
import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import * as XLSX from 'xlsx';
import { SupabaseService } from '../../../../core/services/supabase';
import { AuthService } from '../../../../core/services/auth';

interface Fields { first_name: string; last_name: string; email: string; phone: string; gender: string; date_of_birth: string; join_date: string; address: string; city: string; }
interface FixRow { n: number; error: string; f: Fields; state: 'edit' | 'saving' | 'saved'; msg: string; }
type Err = { message: string; type: string };

const ALIAS: Record<string, keyof Fields> = {
  'first name': 'first_name', first_name: 'first_name', firstname: 'first_name', 'last name': 'last_name', last_name: 'last_name', lastname: 'last_name', surname: 'last_name',
  email: 'email', 'email address': 'email', phone: 'phone', 'phone number': 'phone', phone_number: 'phone', phonenumber: 'phone', mobile: 'phone', 'mobile number': 'phone',
  gender: 'gender', 'date of birth': 'date_of_birth', date_of_birth: 'date_of_birth', dob: 'date_of_birth', dateofbirth: 'date_of_birth', birthday: 'date_of_birth',
  'join date': 'join_date', join_date: 'join_date', joindate: 'join_date', 'membership date': 'join_date', address: 'address', city: 'city',
};

function normDate(v: string): string {
  const s = (v || '').trim(); if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{5}$/.test(s)) { const d = new Date(Date.UTC(1899, 11, 30)); d.setUTCDate(d.getUTCDate() + parseInt(s, 10)); return d.toISOString().split('T')[0]; }
  const m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m) { const c = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; if (!isNaN(new Date(c).getTime())) return c; }
  const d = new Date(s); return isNaN(d.getTime()) ? '' : d.toISOString().split('T')[0];
}
function csvLine(line: string): string[] {
  const out: string[] = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur); return out;
}
/** Clean a header like "Date of Birth (YYYY-MM-DD)*" -> "date of birth" */
function headKey(h: string): string { return String(h || '').replace(/\(.*?\)/g, '').replace(/\*/g, '').replace(/_/g, ' ').trim().toLowerCase().replace(/\s+/g, ' '); }
function toFields(raw: Record<string, string>): Fields {
  const f: Fields = { first_name: '', last_name: '', email: '', phone: '', gender: '', date_of_birth: '', join_date: '', address: '', city: '' };
  for (const [k, v] of Object.entries(raw)) { const key = ALIAS[headKey(k)] || ALIAS[headKey(k).replace(/ /g, '_')]; if (key) f[key] = String(v ?? '').trim(); }
  f.email = f.email.toLowerCase(); f.gender = f.gender.toLowerCase();
  if (!['male', 'female', 'other'].includes(f.gender)) f.gender = '';
  f.date_of_birth = normDate(f.date_of_birth); f.join_date = normDate(f.join_date);
  return f;
}
async function readRows(file: File): Promise<Record<string, string>[]> {
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (ext === 'xlsx' || ext === 'xls') {
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    const rows: any[] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
    return rows.filter((r) => Object.values(r).some((v) => v !== '' && v != null));
  }
  const lines = (await file.text()).split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  const head = csvLine(lines[0] || '');
  return lines.slice(1).map((l) => { const v = csvLine(l); const o: Record<string, string> = {}; head.forEach((h, i) => (o[h] = (v[i] ?? '').trim())); return o; });
}

@Component({
  selector: 'app-import-fix-rows',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <section class="fx" *ngIf="loading || rows.length || note">
    <h4>Fix the rows that failed</h4>
    <p class="sub" *ngIf="rows.length">Correct the details below and save. Each saved member is added straight away, so you do not need to import the file again. (Members that already exist are not listed.)</p>
    <p class="sub" *ngIf="loading">Reading your file…</p>
    <p class="sub" *ngIf="note">{{ note }}</p>

    <div class="card" *ngFor="let r of rows" [class.done]="r.state === 'saved'">
      <div class="hd"><b>Row {{ r.n }}</b><span class="tag ok" *ngIf="r.state === 'saved'">Saved ✓</span></div>
      <div class="why" *ngIf="r.state !== 'saved'">{{ r.error }}</div>
      <div class="grid" *ngIf="r.state !== 'saved'">
        <label>First name*<input [(ngModel)]="r.f.first_name"></label>
        <label>Last name*<input [(ngModel)]="r.f.last_name"></label>
        <label>Email<input [(ngModel)]="r.f.email" inputmode="email"></label>
        <label>Phone<input [(ngModel)]="r.f.phone" inputmode="tel"></label>
        <label>Gender<select [(ngModel)]="r.f.gender"><option value="">Not set</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></select></label>
        <label>Date of birth<input type="date" [(ngModel)]="r.f.date_of_birth"></label>
        <label>Join date<input type="date" [(ngModel)]="r.f.join_date"></label>
        <label>City<input [(ngModel)]="r.f.city"></label>
        <label class="wide">Address<input [(ngModel)]="r.f.address"></label>
      </div>
      <div class="msg" *ngIf="r.msg && r.state !== 'saved'">{{ r.msg }}</div>
      <div class="act" *ngIf="r.state !== 'saved'"><button type="button" class="b" (click)="save(r)" [disabled]="r.state === 'saving'">{{ r.state === 'saving' ? 'Saving…' : 'Save this member' }}</button></div>
    </div>

    <div class="all" *ngIf="pending > 1"><button type="button" class="b" (click)="saveAll()" [disabled]="busy">{{ busy ? 'Saving…' : 'Save all ' + pending + ' members' }}</button></div>
    <div class="fin" *ngIf="rows.length && !pending">All the rows you could fix are saved.</div>
  </section>
  `,
  styles: [`
    .fx{margin-top:18px;border:1px solid #ddd6fe;background:#faf5ff;border-radius:14px;padding:14px 16px}
    h4{margin:0 0 4px;font-size:16px;color:#4c1d95} .sub{margin:0 0 10px;color:#6b7280;font-size:13.5px}
    .card{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:12px;margin-bottom:10px} .card.done{background:#f0fdf4;border-color:#bbf7d0}
    .hd{display:flex;justify-content:space-between;align-items:center} .tag.ok{background:#d1fae5;color:#065f46;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:700}
    .why{background:#fef2f2;color:#991b1b;border-radius:8px;padding:7px 10px;font-size:13px;margin:8px 0}
    .grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px} .grid label{font-size:12px;font-weight:600;color:#4b5563;display:flex;flex-direction:column;gap:3px} .grid .wide{grid-column:1/-1}
    .grid input,.grid select{border:1px solid #d1d5db;border-radius:8px;padding:8px 9px;font:inherit;font-weight:400;color:#111827;background:#fff;min-width:0}
    .msg{color:#b91c1c;font-size:13px;margin-top:8px} .act{margin-top:10px;display:flex;justify-content:flex-end}
    .b{background:#5b21b6;color:#fff;border:0;border-radius:10px;padding:9px 16px;font-weight:700;cursor:pointer;font-size:13.5px} .b:disabled{opacity:.55;cursor:wait}
    .all{display:flex;justify-content:flex-end} .fin{color:#047857;font-weight:700;font-size:14px;margin-top:6px}
    @media(max-width:560px){.grid{grid-template-columns:1fr}}
  `],
})
export class ImportFixRowsComponent implements OnChanges {
  @Input() file: File | null = null;
  @Input() errors: Err[] = [];
  @Output() rowSaved = new EventEmitter<number>();
  rows: FixRow[] = []; loading = false; note = ''; busy = false;
  private sig = '';

  constructor(private supabase: SupabaseService, private auth: AuthService) {}
  get pending(): number { return this.rows.filter((r) => r.state !== 'saved').length; }

  async ngOnChanges(c: SimpleChanges): Promise<void> {
    // read the file once per import; saving a row must not rebuild the list and wipe edits on the other rows
    const sig = (this.file?.name || '') + '|' + (this.file?.size || 0) + '|' + (this.file?.lastModified || 0);
    if (sig === this.sig && this.rows.length) return; this.sig = sig;
    const fixable = this.errors.filter((e) => e.type !== 'duplicate').map((e) => ({ e, n: Number((e.message.match(/^Row (\d+):/) || [])[1]) })).filter((x) => x.n >= 2);
    const keep = this.rows.filter((r) => r.state === 'saved');
    if (!this.file || !fixable.length) { this.rows = keep; this.note = ''; return; }
    this.loading = true; this.note = '';
    try {
      const data = await readRows(this.file);
      const rows: FixRow[] = [];
      for (const x of fixable) {
        const raw = data[x.n - 2]; if (!raw) continue;
        rows.push({ n: x.n, error: x.e.message.replace(/^Row \d+:\s*/, ''), f: toFields(raw), state: 'edit', msg: '' });
      }
      this.rows = [...keep, ...rows].sort((a, b) => a.n - b.n);
      if (!rows.length && !keep.length) this.note = 'The failed rows could not be matched to your file, so please fix them in the file and import again.';
    } catch { this.note = 'Could not read the file again. Please fix the rows in the file and import again.'; }
    this.loading = false;
  }

  private check(f: Fields): string {
    if (!f.first_name.trim() || !f.last_name.trim()) return 'First name and last name are required.';
    if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) return 'That email does not look right (example: name@example.com).';
    return '';
  }

  async save(r: FixRow): Promise<boolean> {
    r.msg = this.check(r.f); if (r.msg) return false;
    const churchId = this.auth.getChurchId(); if (!churchId) { r.msg = 'Please sign in again.'; return false; }
    r.state = 'saving';
    const email = r.f.email.trim().toLowerCase() || null; const phone = r.f.phone.trim() || null;
    try {
      if (email) { const { data } = await this.supabase.client.from('members').select('id').eq('church_id', churchId).ilike('email', email).limit(1); if (data?.length) throw new Error(`A member with the email "${email}" already exists.`); }
      if (phone) { const { data } = await this.supabase.client.from('members').select('id').eq('church_id', churchId).eq('phone_primary', phone).limit(1); if (data?.length) throw new Error(`A member with the phone "${phone}" already exists.`); }
      const { error } = await this.supabase.client.from('members').insert({
        first_name: r.f.first_name.trim(), last_name: r.f.last_name.trim(), email, phone_primary: phone, gender: r.f.gender || null,
        date_of_birth: r.f.date_of_birth || null, address: r.f.address.trim() || null, city: r.f.city.trim() || null,
        join_date: r.f.join_date || new Date().toISOString().split('T')[0], church_id: churchId, branch_id: this.auth.getBranchId() || null,
        membership_status: 'active', is_new_convert: false, is_visitor: false,
      });
      if (error) throw new Error(error.message.startsWith('QUOTA_EXCEEDED') ? 'Your plan\'s member limit has been reached. Upgrade your plan to add more.' : error.message);
      r.state = 'saved'; r.msg = ''; this.rowSaved.emit(r.n); return true;
    } catch (e: any) { r.state = 'edit'; r.msg = e?.message || 'Could not save this member.'; return false; }
  }

  async saveAll(): Promise<void> {
    this.busy = true;
    for (const r of this.rows.filter((x) => x.state !== 'saved')) await this.save(r);
    this.busy = false;
  }
}
