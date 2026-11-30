// src/app/features/prayer/prayer-requests.ts
// STANDALONE page used by both sides:
//   members  -> send a private request + see replies
//   pastors / church admins -> inbox, mark "praying" / "answered", reply, and a public link so people who have not
//                              signed up (visitors, friends) can send a request too. Admins do not write requests here.
// Route it with loadComponent (see INSTALL.md). Do NOT put it in any module's `declarations`.
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth';
import { PageShellComponent } from '../../../shared/page-shell/page-shell';
import { PrayerLink, PrayerCategory, MyPrayerRequest, InboxPrayerRequest, PrayerStatus, PrayerService } from '../prayer.service';


const STAFF_ROLES = ['church_admin', 'pastor', 'senior_pastor', 'associate_pastor'];

@Component({
  selector: 'app-prayer-requests',
  standalone: true,
  imports: [CommonModule, FormsModule, PageShellComponent],
  template: `
  <app-page-shell>
  <div class="pr">
    <button type="button" class="back" (click)="goBack()"><span aria-hidden="true">←</span> Back</button>
    <h1>Prayer requests</h1>

    <!-- ═════════ PASTOR / ADMIN INBOX ═════════ -->
    <ng-container *ngIf="isStaff; else memberView">
      <p class="sub">Private requests from your members and from people who used your prayer link. Only pastors and church admins can see these.</p>

      <div class="card linkbox">
        <div class="row"><strong>Prayer link for people who have not signed up</strong>
          <span class="chip" [ngClass]="link?.enabled ? 'answered' : 'archived'" *ngIf="link">{{ link.enabled ? 'On' : 'Off' }}</span></div>
        <p class="muted2">Send this link by WhatsApp, SMS or put it on your church website. Anyone can open it and send a request, with or without a name. You will see it below.</p>
        <div class="muted" *ngIf="linkLoading">Getting your link…</div>
        <code class="url" *ngIf="link">{{ linkUrl }}</code>
        <div class="actions" *ngIf="link">
          <button type="button" class="b" (click)="copy(linkUrl)">Copy link</button>
          <button type="button" class="b sec" (click)="copy(linkMessage)">Copy WhatsApp message</button>
          <a class="b sec as-a" [href]="linkUrl" target="_blank" rel="noopener">Preview</a>
          <button type="button" class="b sec" (click)="toggleLink()">{{ link.enabled ? 'Turn off' : 'Turn on' }}</button>
          <button type="button" class="b sec" (click)="newLink()">Make a new link</button>
        </div>
        <div class="ok" *ngIf="copied">Copied. Paste it into WhatsApp or SMS.</div>
        <div class="err" *ngIf="linkError">{{ linkError }}</div>
      </div>
      <div class="tabs">
        <button *ngFor="let t of tabs" type="button" [class.on]="filter === t.key" (click)="setFilter(t.key)">{{ t.label }}</button>
      </div>
      <div class="err" *ngIf="error">{{ error }}</div>
      <div class="empty" *ngIf="loading">Loading…</div>
      <div class="empty" *ngIf="!loading && inbox.length === 0">No requests here yet.</div>

      <div class="card" *ngFor="let r of inbox">
        <div class="row">
          <strong>{{ r.is_anonymous ? (r.source === 'link' ? 'Anonymous visitor' : 'Anonymous member') : (r.requester_name || (r.source === 'link' ? 'A visitor' : 'A member')) }}</strong>
          <span class="chip visitor" *ngIf="r.source === 'link'">From your link</span>
          <span class="chip" [ngClass]="r.status">{{ label(r.status) }}</span>
          <span class="chip cat">{{ r.category }}</span>
          <span class="muted">{{ r.created_at | date:'mediumDate' }}</span>
        </div>
        <p class="body">{{ r.request }}</p>
        <p class="muted contact" *ngIf="r.source === 'link' && r.requester_phone">📞 <a [href]="'tel:' + r.requester_phone">{{ r.requester_phone }}</a> · <a [href]="wa(r.requester_phone)" target="_blank" rel="noopener">WhatsApp</a> (visitors cannot read replies here, so call or message them)</p>
        <p class="reply" *ngIf="r.pastor_response"><b>Your reply:</b> {{ r.pastor_response }}</p>
        <p class="muted contact" *ngIf="r.source === 'link' && r.requester_phone && r.pastor_response">Send your reply to them:
          <a [href]="wa(r.requester_phone, r.pastor_response)" target="_blank" rel="noopener">WhatsApp</a> ·
          <a [href]="sms(r.requester_phone, r.pastor_response)">Text message</a></p>

        <div class="actions" *ngIf="replyFor !== r.id">
          <button type="button" class="b sec" *ngIf="r.status === 'open'" (click)="setStatus(r, 'praying')">We are praying</button>
          <button type="button" class="b sec" *ngIf="r.status !== 'answered'" (click)="setStatus(r, 'answered')">Mark answered</button>
          <button type="button" class="b sec" *ngIf="r.status !== 'archived'" (click)="setStatus(r, 'archived')">Archive</button>
          <button type="button" class="b" (click)="startReply(r)">{{ r.pastor_response ? 'Edit reply' : 'Reply' }}</button>
        </div>
        <div *ngIf="replyFor === r.id" class="replybox">
          <textarea [(ngModel)]="replyText" rows="3" maxlength="1000" placeholder="Write an encouraging word or scripture…"></textarea>
          <div class="actions">
            <button type="button" class="b" [disabled]="saving" (click)="sendReply(r)">{{ saving ? 'Saving…' : 'Send reply' }}</button>
            <button type="button" class="b sec" (click)="replyFor = null">Cancel</button>
          </div>
        </div>
      </div>
    </ng-container>

    <!-- ═════════ MEMBER VIEW ═════════ -->
    <ng-template #memberView>
      <p class="sub">Share a prayer need privately with your pastors. It is not shown to other members.</p>

      <form class="card form" (ngSubmit)="submit()" #f="ngForm">
        <label>What would you like us to pray about?</label>
        <textarea name="req" [(ngModel)]="text" rows="4" maxlength="2000" required placeholder="Type your request…"></textarea>
        <div class="muted right">{{ text.length }}/2000</div>
        <div class="grid">
          <div>
            <label>Category</label>
            <select name="cat" [(ngModel)]="category">
              <option *ngFor="let c of categories" [value]="c.key">{{ c.label }}</option>
            </select>
          </div>
          <label class="check"><input type="checkbox" name="anon" [(ngModel)]="anonymous" /> Send anonymously (pastors will not see my name)</label>
        </div>
        <div class="err" *ngIf="error">{{ error }}</div>
        <div class="ok" *ngIf="ok">{{ ok }}</div>
        <button type="submit" class="b" [disabled]="saving || text.trim().length < 5">{{ saving ? 'Sending…' : 'Send prayer request' }}</button>
      </form>

      <h2>My requests</h2>
      <div class="empty" *ngIf="loading">Loading…</div>
      <div class="empty" *ngIf="!loading && mine.length === 0">You have not sent any requests yet.</div>
      <div class="card" *ngFor="let r of mine">
        <div class="row">
          <span class="chip" [ngClass]="r.status">{{ label(r.status) }}</span>
          <span class="chip cat">{{ r.category }}</span>
          <span class="muted">{{ r.created_at | date:'mediumDate' }}</span>
          <span class="muted" *ngIf="r.is_anonymous">· anonymous</span>
        </div>
        <p class="body">{{ r.request }}</p>
        <p class="reply" *ngIf="r.pastor_response"><b>Pastor’s reply:</b> {{ r.pastor_response }}</p>
        <div class="actions">
          <button type="button" class="b sec" *ngIf="r.status !== 'answered'" (click)="mineAction(r, 'answered')">God answered this</button>
          <button type="button" class="b sec" (click)="mineAction(r, 'withdraw')">Withdraw</button>
        </div>
      </div>
    </ng-template>
  </div>
  </app-page-shell>
  `,
  styles: [`
    .pr{padding:20px;max-width:820px;margin:0 auto;box-sizing:border-box;width:100%}
    .back{display:inline-flex;align-items:center;gap:8px;background:#fff;border:1px solid #d1d5db;border-radius:999px;padding:8px 16px;font-size:14px;font-weight:600;color:#111827;cursor:pointer;margin-bottom:14px}
    .back:hover{background:#f9fafb}
    .seg{margin-bottom:16px}
    h1{font-size:22px;margin:0 0 4px;color:#111827} h2{font-size:17px;margin:24px 0 10px}
    .sub{color:#6b7280;font-size:14px;margin:0 0 16px}
    .tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px}
    .tabs button{padding:7px 14px;border-radius:999px;border:0;background:#f3f4f6;color:#374151;font-weight:600;font-size:13px;cursor:pointer}
    .tabs button.on{background:#5b2bb5;color:#fff}
    .card{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:14px 16px;margin-bottom:12px}
    .form label{display:block;font-size:13px;font-weight:600;color:#374151;margin:8px 0 4px}
    .form .check{display:flex;gap:8px;align-items:center;font-weight:500;margin-top:22px}
    textarea,select{width:100%;box-sizing:border-box;border:1px solid #d1d5db;border-radius:8px;padding:9px 10px;font-size:14px;font-family:inherit;background:#fff}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:6px 0 12px} @media(max-width:560px){.grid{grid-template-columns:1fr}}
    .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
    .body{margin:10px 0;white-space:pre-wrap;color:#111827;font-size:15px}
    .reply{background:#f5f3ff;border-radius:8px;padding:8px 10px;margin:8px 0;font-size:14px;color:#4c1d95}
    .muted{color:#6b7280;font-size:12px} .right{text-align:right}
    .chip{padding:2px 9px;border-radius:999px;font-size:12px;font-weight:600;background:#f3f4f6;color:#4b5563}
    .chip.open{background:#fef3c7;color:#92400e}.chip.praying{background:#dbeafe;color:#1e40af}
    .chip.answered{background:#d1fae5;color:#065f46}.chip.archived{background:#f3f4f6;color:#6b7280}
    .chip.visitor{background:#ede9fe;color:#5b21b6}
    .linkbox{background:#faf5ff;border-color:#ddd6fe}
    .muted2{color:#6b7280;font-size:13px;margin:6px 0 8px}
    .url{display:block;font-size:12.5px;background:#fff;border:1px solid #e5e7eb;border-radius:8px;padding:8px 10px;word-break:break-all;margin:6px 0}
    .as-a{text-decoration:none;display:inline-block}
    .contact a{color:#5b2bb5;font-weight:600;text-decoration:none}
    .actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
    .b{background:#5b2bb5;color:#fff;border:0;border-radius:8px;padding:8px 14px;font-weight:600;cursor:pointer;font-size:13px}
    .b.sec{background:#fff;color:#374151;border:1px solid #d1d5db}
    .b:disabled{opacity:.5;cursor:not-allowed}
    .err{background:#fee2e2;color:#991b1b;padding:9px 12px;border-radius:8px;margin:8px 0;font-size:14px}
    .ok{background:#d1fae5;color:#065f46;padding:9px 12px;border-radius:8px;margin:8px 0;font-size:14px}
    .empty{padding:24px;text-align:center;color:#6b7280}
  `],
})
export class PrayerRequestsComponent implements OnInit {
  isStaff = false;
  link: PrayerLink | null = null; linkLoading = false; linkError = ''; copied = false;
  loading = false; saving = false; error = ''; ok = '';

  // member
  text = ''; category: PrayerCategory = 'general'; anonymous = false;
  mine: MyPrayerRequest[] = [];
  categories: { key: PrayerCategory; label: string }[] = [
    { key: 'general', label: 'General' }, { key: 'healing', label: 'Healing' }, { key: 'family', label: 'Family' },
    { key: 'finance', label: 'Finances / work' }, { key: 'guidance', label: 'Guidance' },
    { key: 'thanksgiving', label: 'Thanksgiving' }, { key: 'other', label: 'Other' },
  ];

  // staff
  inbox: InboxPrayerRequest[] = [];
  filter: PrayerStatus | 'all' = 'open';
  tabs: { key: PrayerStatus | 'all'; label: string }[] = [
    { key: 'open', label: 'New' }, { key: 'praying', label: 'Praying' },
    { key: 'answered', label: 'Answered' }, { key: 'archived', label: 'Archived' }, { key: 'all', label: 'All' },
  ];
  replyFor: string | null = null; replyText = '';

  constructor(private prayer: PrayerService, private auth: AuthService, private location: Location, private router: Router) {}

  ngOnInit(): void {
    this.isStaff = STAFF_ROLES.includes(String(this.auth.getUserRole() ?? ''));
    this.reload();
    if (this.isStaff) this.loadLink();
  }

  goBack(): void {
    // go to the previous screen; if this page was opened directly, fall back to the dashboard
    if (window.history.length > 1) this.location.back();
    else this.router.navigate(['/main/dashboard']);
  }

  // ── public link (people who have not signed up) ──
  get linkUrl(): string { return this.link ? `${window.location.origin}/public/prayer/${this.link.code}` : ''; }
  get linkMessage(): string { return `Do you have a prayer need? Send it to our pastors privately here: ${this.linkUrl}`; }
  async loadLink(): Promise<void> {
    this.linkLoading = true; this.linkError = '';
    try { this.link = await this.prayer.getLink(); } catch (e: any) { this.linkError = e?.message || 'Could not get the link. Run prayer_public.sql in Supabase first.'; }
    this.linkLoading = false;
  }
  async toggleLink(): Promise<void> {
    if (!this.link) return; this.linkError = '';
    try { this.link = await this.prayer.setLink(!this.link.enabled); } catch (e: any) { this.linkError = e?.message || 'Could not change the link.'; }
  }
  async newLink(): Promise<void> {
    if (!confirm('Make a new link? The old link will stop working, so anyone holding it will need the new one.')) return;
    try { this.link = await this.prayer.setLink(null, true); } catch (e: any) { this.linkError = e?.message || 'Could not make a new link.'; }
  }
  async copy(text: string): Promise<void> {
    try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
    this.copied = true; setTimeout(() => (this.copied = false), 2500);
  }
  wa(phone: string, text?: string): string {
    let n = String(phone).replace(/[^\d+]/g, '').replace(/^\+/, '');
    if (n.startsWith('0')) n = '233' + n.slice(1);
    return 'https://wa.me/' + n + (text ? '?text=' + encodeURIComponent(text) : '');
  }
  /** Opens the phone's own messaging app with the reply filled in (uses the pastor's own airtime, not church SMS credits). */
  sms(phone: string, text: string): string {
    let n = String(phone).replace(/[^\d+]/g, '');
    if (n.startsWith('0')) n = '+233' + n.slice(1); else if (!n.startsWith('+')) n = '+' + n;
    return 'sms:' + n + '?&body=' + encodeURIComponent(text);
  }

  label(s: PrayerStatus): string {
    return ({ open: 'New', praying: 'Praying', answered: 'Answered', archived: 'Archived' } as Record<PrayerStatus, string>)[s];
  }

  async reload(): Promise<void> {
    this.loading = true; this.error = '';
    try {
      if (this.isStaff) this.inbox = await this.prayer.inbox(this.filter);
      else this.mine = await this.prayer.myRequests();
    } catch (e: any) { this.error = e?.message || 'Could not load.'; }
    this.loading = false;
  }

  // ── member ──
  async submit(): Promise<void> {
    if (this.saving || this.text.trim().length < 5) return;
    this.saving = true; this.error = ''; this.ok = '';
    try {
      await this.prayer.submit(this.text.trim(), this.category, this.anonymous);
      this.text = ''; this.anonymous = false; this.category = 'general';
      this.ok = 'Your request has been sent to your pastors. We are praying with you.';
      await this.reload();
    } catch (e: any) { this.error = e?.message || 'Could not send.'; }
    this.saving = false;
  }

  async mineAction(r: MyPrayerRequest, action: 'answered' | 'withdraw'): Promise<void> {
    if (action === 'withdraw' && !confirm('Withdraw this request?')) return;
    try { await this.prayer.updateMine(r.id, action); await this.reload(); }
    catch (e: any) { this.error = e?.message || 'Could not update.'; }
  }

  // ── staff ──
  setFilter(k: PrayerStatus | 'all'): void { this.filter = k; this.reload(); }

  async setStatus(r: InboxPrayerRequest, s: PrayerStatus): Promise<void> {
    try { await this.prayer.respond(r.id, s, null); await this.reload(); }
    catch (e: any) { this.error = e?.message || 'Could not update.'; }
  }

  startReply(r: InboxPrayerRequest): void { this.replyFor = r.id; this.replyText = r.pastor_response || ''; }

  async sendReply(r: InboxPrayerRequest): Promise<void> {
    if (!this.replyText.trim()) return;
    this.saving = true;
    try {
      await this.prayer.respond(r.id, r.status === 'open' ? 'praying' : r.status, this.replyText);
      this.replyFor = null; this.replyText = '';
      await this.reload();
    } catch (e: any) { this.error = e?.message || 'Could not save.'; }
    this.saving = false;
  }
}
