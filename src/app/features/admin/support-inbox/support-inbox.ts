// src/app/features/admin/support-inbox/support-inbox.ts
// STANDALONE super-admin page: messages from church admins. Read, reply, mark closed.
// Every reply also emails (and SMSes) the church admin through the notify-support function.
// Route (inside AdminModule routes):  { path: 'support', loadComponent: () => import('./support-inbox/support-inbox').then(m => m.SupportInboxComponent) }
import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SupabaseService } from '../../../core/services/supabase';

interface Row { id: string; subject: string; category: string; status: string; admin_unread: boolean; created_at: string; last_message_at: string;
  church?: string; contact_name?: string; contact_email?: string; contact_phone?: string; messages: number; preview?: string; }
interface Msg { id: string; sender_role: 'church' | 'staff'; sender_name?: string; body: string; created_at: string; }
interface Detail { ticket: { id: string; subject: string; category: string; status: string; created_at: string; church?: string; contact_name?: string; contact_email?: string; contact_phone?: string }; messages: Msg[]; }
interface Counts { unread: number; open: number; answered: number; closed: number; all: number; }

@Component({
  selector: 'app-support-inbox',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div class="si">
    <div class="top">
      <div><h1>Support inbox</h1><p class="sub">Messages from church admins. You are alerted by email and SMS when one arrives.</p></div>
      <input class="search" type="search" placeholder="Search church, name or subject" [(ngModel)]="search" (ngModelChange)="onSearch()" />
    </div>
    <div class="tabs">
      <button type="button" *ngFor="let t of tabs" [class.on]="filter === t.key" (click)="setFilter(t.key)">
        {{ t.label }}<span class="n" *ngIf="counts && counts[t.key] !== undefined">{{ counts[t.key] }}</span>
      </button>
    </div>
    <div class="err" *ngIf="error">{{ error }}</div>

    <div class="grid">
      <aside class="list" [class.hide]="!!detail">
        <div class="empty" *ngIf="loaded && !rows.length">Nothing here yet.</div>
        <button type="button" class="row" *ngFor="let r of rows" [class.on]="detail?.ticket?.id === r.id" (click)="open(r.id)">
          <div class="r1"><b>{{ r.church || 'Unknown church' }}</b><span class="dot" *ngIf="r.admin_unread"></span></div>
          <div class="r2">{{ r.subject }}</div>
          <div class="r3"><span class="chip" [ngClass]="r.status">{{ label(r.status) }}</span><span>{{ r.messages }} msg · {{ r.last_message_at | date:'d MMM, h:mm a' }}</span></div>
        </button>
      </aside>

      <section class="pane" [class.hide]="!detail">
        <div class="empty desk" *ngIf="!detail">Pick a message on the left.</div>
        <div class="card" *ngIf="detail">
          <button type="button" class="back" (click)="detail = null">← All messages</button>
          <div class="head">
            <div>
              <h2>{{ detail.ticket.subject }}</h2>
              <div class="muted">{{ detail.ticket.church }} · {{ catLabel(detail.ticket.category) }} · {{ detail.ticket.created_at | date:'d MMM y, h:mm a' }}</div>
              <div class="who">
                <b>{{ detail.ticket.contact_name || 'Church admin' }}</b>
                <ng-container *ngIf="detail.ticket.contact_phone">
                  <a class="mini" [href]="'tel:' + intl(detail.ticket.contact_phone)">Call {{ detail.ticket.contact_phone }}</a>
                  <a class="mini wa" [href]="wa(detail.ticket.contact_phone)" target="_blank" rel="noopener">WhatsApp</a>
                </ng-container>
                <a class="mini" *ngIf="detail.ticket.contact_email" [href]="'mailto:' + detail.ticket.contact_email">{{ detail.ticket.contact_email }}</a>
              </div>
            </div>
            <div class="st">
              <button type="button" class="b sec" *ngIf="detail.ticket.status !== 'closed'" (click)="setStatus('closed')">Mark closed</button>
              <button type="button" class="b sec" *ngIf="detail.ticket.status === 'closed'" (click)="setStatus('open')">Reopen</button>
            </div>
          </div>
          <div class="thread">
            <div class="msg" *ngFor="let m of detail.messages" [class.us]="m.sender_role === 'staff'">
              <div class="w">{{ m.sender_role === 'staff' ? 'Churchmann team' : (m.sender_name || 'Church admin') }} <span>{{ m.created_at | date:'d MMM, h:mm a' }}</span></div>
              <div class="bubble">{{ m.body }}</div>
            </div>
          </div>
          <form (ngSubmit)="reply()" class="replybox">
            <textarea [(ngModel)]="replyText" name="reply" rows="4" maxlength="5000" placeholder="Write your reply. The church admin is notified by email{{ detail.ticket.contact_phone ? ' and SMS' : '' }}."></textarea>
            <div class="ok" *ngIf="notice">{{ notice }}</div>
            <button class="b" type="submit" [disabled]="busy || !replyText.trim()">{{ busy ? 'Sending…' : 'Send reply' }}</button>
          </form>
        </div>
      </section>
    </div>
  </div>
  `,
  styles: [`
    .si { max-width: 1100px; margin: 0 auto; padding: 4px 0 40px; }
    h1 { margin: 0 0 4px; font-size: 1.5rem; color: #111827; } h2 { margin: 0 0 4px; font-size: 1.1rem; color: #111827; }
    .sub, .muted { color: #6b7280; font-size: .88rem; } .sub { margin: 0; }
    .top { display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; align-items: flex-end; margin-bottom: 14px; }
    .search { border: 1px solid #d1d5db; border-radius: 999px; padding: 9px 16px; font: inherit; min-width: 240px; max-width: 100%; box-sizing: border-box; }
    .tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 14px; }
    .tabs button { border: 1px solid #e5e7eb; background: #fff; border-radius: 999px; padding: 7px 14px; cursor: pointer; font-size: .86rem; color: #374151; }
    .tabs button.on { background: #5b21b6; border-color: #5b21b6; color: #fff; }
    .n { margin-left: 7px; background: rgba(0,0,0,.08); border-radius: 999px; padding: 1px 7px; font-size: .75rem; font-weight: 700; } .tabs .on .n { background: rgba(255,255,255,.25); }
    .grid { display: grid; grid-template-columns: 340px 1fr; gap: 16px; align-items: start; }
    .list { display: flex; flex-direction: column; gap: 8px; }
    .row { text-align: left; background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px 14px; cursor: pointer; width: 100%; display: block; }
    .row.on { border-color: #7c3aed; box-shadow: 0 0 0 2px #ede9fe; }
    .r1 { display: flex; justify-content: space-between; color: #111827; font-size: .92rem; }
    .r2 { color: #374151; font-size: .86rem; margin: 3px 0 7px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .r3 { display: flex; justify-content: space-between; align-items: center; gap: 8px; color: #9ca3af; font-size: .74rem; }
    .dot { width: 10px; height: 10px; border-radius: 50%; background: #ef4444; margin-top: 4px; flex: none; }
    .chip { font-size: .72rem; font-weight: 700; padding: 2px 9px; border-radius: 999px; background: #f3f4f6; color: #4b5563; }
    .chip.open { background: #fef3c7; color: #92400e; } .chip.answered { background: #d1fae5; color: #065f46; }
    .card { background: #fff; border: 1px solid #e5e7eb; border-radius: 14px; padding: 18px; }
    .head { display: flex; flex-wrap: wrap; gap: 10px; justify-content: space-between; }
    .who { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 10px; font-size: .88rem; }
    .mini { text-decoration: none; font-size: .78rem; font-weight: 700; padding: 5px 11px; border-radius: 999px; background: #111827; color: #fff; word-break: break-all; }
    .mini.wa { background: #1fa855; }
    .b { background: #5b21b6; color: #fff; border: 0; border-radius: 999px; padding: 10px 20px; font-weight: 700; cursor: pointer; }
    .b.sec { background: #fff; color: #111827; border: 1px solid #d1d5db; padding: 8px 16px; } .b[disabled] { opacity: .55; cursor: default; }
    .thread { display: flex; flex-direction: column; gap: 12px; margin: 16px 0; }
    .msg { max-width: 88%; } .msg.us { align-self: flex-end; }
    .w { font-size: .75rem; color: #6b7280; margin-bottom: 3px; font-weight: 600; } .w span { font-weight: 400; margin-left: 6px; } .msg.us .w { text-align: right; }
    .bubble { background: #f3f4f6; border-radius: 12px; padding: 10px 14px; white-space: pre-wrap; color: #111827; font-size: .93rem; line-height: 1.5; }
    .msg.us .bubble { background: #ede9fe; }
    .replybox { border-top: 1px solid #f3f4f6; padding-top: 14px; display: grid; gap: 10px; justify-items: start; }
    .replybox textarea { width: 100%; box-sizing: border-box; border: 1px solid #d1d5db; border-radius: 10px; padding: 10px 12px; font: inherit; resize: vertical; }
    .err { color: #b91c1c; font-size: .86rem; margin-bottom: 8px; } .ok { background: #ecfdf5; color: #065f46; border-radius: 10px; padding: 8px 12px; font-size: .86rem; }
    .empty { color: #6b7280; padding: 14px 2px; font-size: .9rem; }
    .back { display: none; background: none; border: 0; color: #5b21b6; font-weight: 700; padding: 0 0 10px; cursor: pointer; }
    @media (max-width: 860px) {
      .grid { grid-template-columns: 1fr; } .hide { display: none; } .back { display: block; } .desk { display: none; } .msg { max-width: 100%; }
      .search { width: 100%; }
    }
  `],
})
export class SupportInboxComponent implements OnInit, OnDestroy {
  tabs: { key: 'unread' | 'open' | 'answered' | 'closed' | 'all'; label: string }[] = [
    { key: 'unread', label: 'Unread' }, { key: 'open', label: 'Waiting for us' }, { key: 'answered', label: 'Replied' }, { key: 'closed', label: 'Closed' }, { key: 'all', label: 'All' },
  ];
  filter: 'unread' | 'open' | 'answered' | 'closed' | 'all' = 'open';
  search = ''; rows: Row[] = []; counts: Counts | null = null; loaded = false;
  detail: Detail | null = null; replyText = ''; busy = false; error = ''; notice = '';
  private timer: any; private searchTimer: any;
  private cats: Record<string, string> = { bug: 'Something not working', sms: 'SMS or email', billing: 'Billing', question: 'Question', feature: 'Idea', other: 'Other' };

  constructor(private supabase: SupabaseService) {}

  async ngOnInit(): Promise<void> {
    await this.loadCounts();
    if (this.counts && this.counts.unread > 0) this.filter = 'unread';
    await this.loadList();
    this.timer = setInterval(() => { this.loadCounts(); this.loadList(); }, 30000);
  }
  ngOnDestroy(): void { clearInterval(this.timer); clearTimeout(this.searchTimer); }

  private async rpc<T>(fn: string, args: any = {}): Promise<T | null> {
    const { data, error } = await this.supabase.client.rpc(fn, args);
    if (error) { this.error = error.message || 'Something went wrong.'; return null; }
    this.error = ''; return data as T;
  }
  async loadCounts(): Promise<void> { this.counts = await this.rpc<Counts>('admin_support_counts'); }
  async loadList(): Promise<void> {
    this.rows = (await this.rpc<Row[]>('admin_support_list', { p_status: this.filter, p_search: this.search || null, p_limit: 100, p_offset: 0 })) || [];
    this.loaded = true;
  }
  setFilter(k: any): void { this.filter = k; this.detail = null; this.loadList(); }
  onSearch(): void { clearTimeout(this.searchTimer); this.searchTimer = setTimeout(() => this.loadList(), 300); }

  async open(id: string): Promise<void> {
    this.notice = ''; this.replyText = '';
    this.detail = await this.rpc<Detail>('support_get_ticket', { p_id: id });
    const r = this.rows.find(x => x.id === id); if (r) r.admin_unread = false;
    this.loadCounts();
  }

  async reply(): Promise<void> {
    if (!this.detail || this.busy || !this.replyText.trim()) return;
    this.busy = true; this.notice = '';
    try {
      const { data, error } = await this.supabase.client.rpc('support_reply', { p_ticket_id: this.detail.ticket.id, p_body: this.replyText });
      if (error || !data?.success) { this.error = error?.message || data?.error || 'Could not send.'; return; }
      this.replyText = '';
      let sent = false;
      try {
        const r = await this.supabase.client.functions.invoke('notify-support', { body: { message_id: data.message_id } });
        sent = !r.error && !!r.data?.ok;
      } catch { sent = false; }
      this.notice = sent ? 'Reply sent. The church admin was notified.' : 'Reply saved. The email/SMS could not be sent, but they will see it when they open Help & Support.';
      this.detail = await this.rpc<Detail>('support_get_ticket', { p_id: this.detail.ticket.id });
      this.loadList(); this.loadCounts();
    } finally { this.busy = false; }
  }

  async setStatus(s: 'open' | 'closed'): Promise<void> {
    if (!this.detail) return;
    const { data, error } = await this.supabase.client.rpc('admin_support_set_status', { p_id: this.detail.ticket.id, p_status: s });
    if (error || !data?.success) { this.error = error?.message || data?.error || 'Could not change the status.'; return; }
    this.detail.ticket.status = s; this.loadList(); this.loadCounts();
  }

  label(s: string): string { return s === 'answered' ? 'Replied' : s === 'closed' ? 'Closed' : 'Waiting for us'; }
  catLabel(k: string): string { return this.cats[k] || 'Other'; }
  intl(p: string): string { const d = p.replace(/\D/g, ''); return d.startsWith('233') ? '+' + d : '+233' + d.replace(/^0/, ''); }
  wa(p: string): string { return 'https://wa.me/' + this.intl(p).replace('+', ''); }
}
