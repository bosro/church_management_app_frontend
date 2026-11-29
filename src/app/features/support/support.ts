// src/app/features/support/support.ts
// STANDALONE page for church admins / pastors: "Help & Support".
//  - message the Churchmann team (we get an email + SMS straight away)
//  - see our replies here (you also get an email / SMS when we reply)
//  - call or WhatsApp us from the same page
// Route (features-routing):  { path: 'support', loadComponent: () => import('./support/support').then(m => m.SupportComponent) }
import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SupabaseService } from '../../core/services/supabase';
import { PageShellComponent } from '../../shared/page-shell/page-shell';

// Shown on the page (edit here to change)
const TEAM_PHONES = ['0593706706', '0546785064'];

interface Ticket { id: string; subject: string; category: string; status: string; church_unread: boolean; created_at: string; last_message_at: string; preview?: string; }
interface Msg { id: string; sender_role: 'church' | 'staff'; sender_name?: string; body: string; created_at: string; }
interface Detail { ticket: { id: string; subject: string; category: string; status: string; created_at: string }; messages: Msg[]; }

@Component({
  selector: 'app-support',
  standalone: true,
  imports: [CommonModule, FormsModule, PageShellComponent],
  template: `
  <app-page-shell>
  <div class="sp">
    <h1>Help &amp; Support</h1>
    <p class="sub">Something not working, or a question? Message the Churchmann team here. We are alerted by email and SMS and reply in this page.</p>

    <div class="call">
      <div><b>Need us quickly?</b><span class="muted"> Call or WhatsApp</span></div>
      <div class="nums">
        <span class="num" *ngFor="let p of phones">
          <b>{{ pretty(p) }}</b>
          <a class="mini" [href]="'tel:' + intl(p)">Call</a>
          <a class="mini wa" [href]="waLink(p)" target="_blank" rel="noopener">WhatsApp</a>
        </span>
      </div>
    </div>

    <div class="grid">
      <!-- left: conversations -->
      <aside class="side" [class.hide]="view !== 'list'">
        <button type="button" class="btn" (click)="startNew()">+ New message</button>
        <div class="empty" *ngIf="loaded && !tickets.length">No messages yet.</div>
        <button type="button" class="tk" *ngFor="let t of tickets" [class.on]="detail?.ticket?.id === t.id" (click)="open(t.id)">
          <div class="r1"><b>{{ t.subject }}</b><span class="dot" *ngIf="t.church_unread" title="New reply"></span></div>
          <div class="r2">{{ t.preview }}</div>
          <div class="r3"><span class="chip" [ngClass]="t.status">{{ statusLabel(t.status) }}</span><span>{{ t.last_message_at | date:'d MMM, h:mm a' }}</span></div>
        </button>
      </aside>

      <!-- right: new message / conversation -->
      <section class="main" [class.hide]="view === 'list'">
        <button type="button" class="back" (click)="view = 'list'">← All messages</button>
        <div class="empty" *ngIf="view === 'list'">Pick a message on the left, or press “New message”.</div>

        <form *ngIf="view === 'new'" (ngSubmit)="send()" class="card">
          <h2>New message to Churchmann</h2>
          <label>What is it about?
            <select [(ngModel)]="form.category" name="category">
              <option *ngFor="let c of categories" [value]="c.key">{{ c.label }}</option>
            </select>
          </label>
          <label>Subject
            <input type="text" [(ngModel)]="form.subject" name="subject" maxlength="140" placeholder="e.g. SMS shows sent but members did not get it" />
          </label>
          <label>Tell us what happened
            <textarea [(ngModel)]="form.body" name="body" rows="6" maxlength="5000" placeholder="What did you do, what did you expect, and what happened instead? Names of pages and any error message help us a lot."></textarea>
          </label>
          <label>Phone we can reach you on <span class="muted">(optional)</span>
            <input type="tel" [(ngModel)]="form.phone" name="phone" placeholder="024 000 0000" />
          </label>
          <div class="err" *ngIf="error">{{ error }}</div>
          <button class="btn" type="submit" [disabled]="busy">{{ busy ? 'Sending…' : 'Send to Churchmann' }}</button>
        </form>

        <div *ngIf="view === 'thread' && detail" class="card">
          <div class="head">
            <div><h2>{{ detail.ticket.subject }}</h2>
              <span class="chip" [ngClass]="detail.ticket.status">{{ statusLabel(detail.ticket.status) }}</span>
              <span class="muted"> · {{ catLabel(detail.ticket.category) }} · {{ detail.ticket.created_at | date:'d MMM y, h:mm a' }}</span></div>
          </div>
          <div class="ok" *ngIf="notice">{{ notice }}</div>
          <div class="thread">
            <div class="msg" *ngFor="let m of detail.messages" [class.us]="m.sender_role === 'staff'">
              <div class="who">{{ m.sender_role === 'staff' ? 'Churchmann team' : 'You' }} <span>{{ m.created_at | date:'d MMM, h:mm a' }}</span></div>
              <div class="bubble">{{ m.body }}</div>
            </div>
          </div>
          <form (ngSubmit)="reply()" class="replybox" *ngIf="detail.ticket.status !== 'closed'; else closed">
            <textarea [(ngModel)]="replyText" name="reply" rows="3" maxlength="5000" placeholder="Write a reply…"></textarea>
            <div class="err" *ngIf="error">{{ error }}</div>
            <button class="btn" type="submit" [disabled]="busy || !replyText.trim()">{{ busy ? 'Sending…' : 'Send reply' }}</button>
          </form>
          <ng-template #closed><p class="muted">This conversation is closed. Start a new message if you still need help.</p></ng-template>
        </div>
      </section>
    </div>
  </div>
  </app-page-shell>
  `,
  styles: [`
    .sp { max-width: 1040px; margin: 0 auto; }
    h1 { margin: 0 0 4px; font-size: 1.6rem; color: #111827; }
    h2 { margin: 0 0 12px; font-size: 1.1rem; color: #111827; }
    .sub, .muted { color: #6b7280; font-size: .9rem; } .sub { margin: 0 0 16px; }
    .call { display: flex; flex-wrap: wrap; gap: 10px 24px; align-items: center; justify-content: space-between; background: #f5f3ff; border: 1px solid #ddd6fe; border-radius: 14px; padding: 12px 16px; margin-bottom: 18px; }
    .nums { display: flex; flex-wrap: wrap; gap: 8px 18px; }
    .num { display: inline-flex; align-items: center; gap: 8px; }
    .mini { text-decoration: none; font-size: .8rem; font-weight: 700; padding: 6px 12px; border-radius: 999px; background: #111827; color: #fff; }
    .mini.wa { background: #1fa855; }
    .grid { display: grid; grid-template-columns: 320px 1fr; gap: 18px; align-items: start; }
    .side { display: flex; flex-direction: column; gap: 8px; }
    .btn { background: #5b21b6; color: #fff; border: 0; border-radius: 999px; padding: 11px 20px; font-weight: 700; cursor: pointer; font-size: .92rem; }
    .btn[disabled] { opacity: .55; cursor: default; }
    .tk { text-align: left; background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 12px 14px; cursor: pointer; display: block; width: 100%; }
    .tk.on { border-color: #7c3aed; box-shadow: 0 0 0 2px #ede9fe; }
    .r1 { display: flex; justify-content: space-between; gap: 8px; color: #111827; font-size: .92rem; }
    .r2 { color: #6b7280; font-size: .83rem; margin: 3px 0 7px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .r3 { display: flex; justify-content: space-between; align-items: center; color: #9ca3af; font-size: .75rem; }
    .dot { width: 10px; height: 10px; border-radius: 50%; background: #ef4444; flex: none; margin-top: 4px; }
    .chip { font-size: .72rem; font-weight: 700; padding: 2px 9px; border-radius: 999px; background: #f3f4f6; color: #4b5563; }
    .chip.open { background: #fef3c7; color: #92400e; } .chip.answered { background: #d1fae5; color: #065f46; }
    .card { background: #fff; border: 1px solid #e5e7eb; border-radius: 14px; padding: 18px; }
    label { display: block; font-size: .85rem; font-weight: 600; color: #374151; margin-bottom: 12px; }
    input, select, textarea { display: block; width: 100%; box-sizing: border-box; margin-top: 5px; border: 1px solid #d1d5db; border-radius: 10px; padding: 10px 12px; font: inherit; font-weight: 400; color: #111827; background: #fff; }
    textarea { resize: vertical; }
    .thread { display: flex; flex-direction: column; gap: 12px; margin: 14px 0; }
    .msg { max-width: 88%; } .msg.us { align-self: flex-end; }
    .who { font-size: .75rem; color: #6b7280; margin-bottom: 3px; font-weight: 600; } .who span { font-weight: 400; margin-left: 6px; }
    .msg.us .who { text-align: right; }
    .bubble { background: #f3f4f6; border-radius: 12px; padding: 10px 14px; white-space: pre-wrap; color: #111827; font-size: .93rem; line-height: 1.5; }
    .msg.us .bubble { background: #ede9fe; }
    .replybox { border-top: 1px solid #f3f4f6; padding-top: 14px; display: grid; gap: 10px; justify-items: start; }
    .replybox textarea { margin-top: 0; }
    .err { color: #b91c1c; font-size: .86rem; } .ok { background: #ecfdf5; color: #065f46; border-radius: 10px; padding: 9px 12px; font-size: .88rem; margin-top: 8px; }
    .empty { color: #6b7280; font-size: .9rem; padding: 10px 2px; }
    .back { display: none; background: none; border: 0; color: #5b21b6; font-weight: 700; padding: 0 0 10px; cursor: pointer; }
    @media (max-width: 800px) {
      .grid { grid-template-columns: 1fr; }
      .hide { display: none; }
      .back { display: block; }
      .msg { max-width: 100%; }
    }
  `],
})
export class SupportComponent implements OnInit, OnDestroy {
  phones = TEAM_PHONES;
  categories = [
    { key: 'bug', label: 'Something is not working' },
    { key: 'sms', label: 'SMS or email' },
    { key: 'billing', label: 'Payments, plan or billing' },
    { key: 'question', label: 'A question about how to do something' },
    { key: 'feature', label: 'An idea or a feature request' },
    { key: 'other', label: 'Something else' },
  ];
  tickets: Ticket[] = []; loaded = false;
  view: 'list' | 'new' | 'thread' = 'list';
  detail: Detail | null = null;
  form = { category: 'bug', subject: '', body: '', phone: '' };
  replyText = ''; busy = false; error = ''; notice = '';
  private timer: any;

  constructor(private supabase: SupabaseService) {}

  async ngOnInit(): Promise<void> {
    await this.loadList();
    this.timer = setInterval(() => this.refresh(), 30000);   // pick up our replies without a reload
  }
  ngOnDestroy(): void { clearInterval(this.timer); }

  private async loadList(): Promise<void> {
    const { data } = await this.supabase.client.rpc('support_my_tickets');
    this.tickets = (data as Ticket[]) || []; this.loaded = true;
    if (!this.tickets.length && this.view === 'list') this.view = 'new';   // first time: go straight to the form
  }
  private async refresh(): Promise<void> {
    if (this.busy) return;
    const { data } = await this.supabase.client.rpc('support_my_tickets');
    this.tickets = (data as Ticket[]) || this.tickets;
    if (this.view === 'thread' && this.detail) await this.load(this.detail.ticket.id);
  }
  private async load(id: string): Promise<void> {
    const { data } = await this.supabase.client.rpc('support_get_ticket', { p_id: id });
    if (data) this.detail = data as Detail;
  }

  startNew(): void { this.error = ''; this.notice = ''; this.form = { category: 'bug', subject: '', body: '', phone: this.form.phone }; this.view = 'new'; }
  async open(id: string): Promise<void> {
    this.error = ''; this.notice = ''; this.replyText = '';
    await this.load(id); this.view = 'thread';
    const t = this.tickets.find(x => x.id === id); if (t) t.church_unread = false;
  }

  async send(): Promise<void> {
    if (this.busy) return;
    this.error = '';
    if (this.form.subject.trim().length < 3) { this.error = 'Add a short subject.'; return; }
    if (this.form.body.trim().length < 5) { this.error = 'Please tell us what happened.'; return; }
    this.busy = true;
    try {
      const { data, error } = await this.supabase.client.rpc('support_create_ticket', {
        p_subject: this.form.subject, p_category: this.form.category, p_body: this.form.body, p_phone: this.form.phone?.trim() || null,
      });
      if (error || !data?.success) { this.error = error?.message || data?.error || 'Could not send. Please try again.'; return; }
      const alerted = await this.notify(data.message_id);
      await this.loadList();
      await this.open(data.ticket_id);
      this.notice = alerted
        ? 'Sent. The Churchmann team has been alerted by email and SMS. We will reply here and by email.'
        : 'Sent. Your message is saved and the team will see it in their inbox.';
    } finally { this.busy = false; }
  }

  async reply(): Promise<void> {
    if (this.busy || !this.detail || !this.replyText.trim()) return;
    this.busy = true; this.error = '';
    try {
      const { data, error } = await this.supabase.client.rpc('support_reply', { p_ticket_id: this.detail.ticket.id, p_body: this.replyText });
      if (error || !data?.success) { this.error = error?.message || data?.error || 'Could not send.'; return; }
      this.replyText = '';
      await this.notify(data.message_id);
      await this.load(this.detail.ticket.id);
      await this.loadList();
    } finally { this.busy = false; }
  }

  /** Email + SMS alert to the team. A failure here never loses the message: it is already saved. */
  private async notify(messageId: string): Promise<boolean> {
    try {
      const { data, error } = await this.supabase.client.functions.invoke('notify-support', { body: { message_id: messageId } });
      return !error && !!data?.ok;
    } catch { return false; }
  }

  statusLabel(s: string): string { return s === 'answered' ? 'Replied' : s === 'closed' ? 'Closed' : 'Waiting for us'; }
  catLabel(k: string): string { return this.categories.find(c => c.key === k)?.label || 'Other'; }
  intl(p: string): string { return '+233' + p.replace(/^0/, ''); }
  pretty(p: string): string { return p.replace(/^(\d{3})(\d{3})(\d{4})$/, '$1 $2 $3'); }
  waLink(p: string): string { return 'https://wa.me/' + this.intl(p).replace('+', '') + '?text=' + encodeURIComponent('Hello Churchmann support, '); }
}
