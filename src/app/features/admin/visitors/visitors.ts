// src/app/features/admin/visitors/visitors.ts
// STANDALONE super-admin page: who visits churchmann.org and the app's sign-in / sign-up pages.
//  - numbers for today / 7 / 30 days, top pages, where visitors came from
//  - "Campaign links": one tagged link per church you call or message, so you can see when THAT church visits
//  - recent visitors with a timeline of what each one looked at, and whether they signed up
// Route (inside AdminModule routes):  { path: 'visitors', loadComponent: () => import('./visitors/visitors').then(m => m.VisitorsComponent) }
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SupabaseService } from '../../../core/services/supabase';

interface Summary {
  visitors: number; page_views: number; from_links: number; signup_clicks: number; signed_in: number;
  top_pages: { path: string; views: number; visitors: number }[]; sources: { source: string; visitors: number }[]; by_day: { day: string; visitors: number }[];
}
interface Visitor {
  visitor_id: string; first_seen: string; last_seen: string; views: number; signup_clicks: number; device?: string; browser?: string; os?: string;
  country?: string; referrer?: string; last_page?: string; campaign?: string; campaign_code?: string; church?: string; signed_in: boolean;
}
interface Campaign {
  id: string; code: string; label: string; contact?: string; note?: string; archived: boolean; created_at: string; views: number; visitors: number;
  last_visit?: string; signed_up: boolean; signup_clicks: number; is_general?: boolean; churches_signed_in?: number;
}
interface Ev { created_at: string; ev: string; site: string; path?: string; title?: string; referrer?: string; }

const SITE = 'https://churchmann.org';
const APP = 'https://web.churchmann.org';

@Component({
  selector: 'app-visitors',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div class="vz">
    <div class="top">
      <div><h1>Visitors</h1><p class="sub">Who looks at your website and sign-in pages, even if they never sign up. No names or IP addresses are stored.</p></div>
      <div class="seg">
        <button type="button" *ngFor="let r of ranges" [class.on]="days === r.d" (click)="setDays(r.d)">{{ r.l }}</button>
      </div>
    </div>
    <div class="err" *ngIf="error">{{ error }}</div>

    <div class="stats" *ngIf="sum">
      <div class="stat"><small>Visitors</small><b>{{ sum.visitors }}</b></div>
      <div class="stat"><small>Page views</small><b>{{ sum.page_views }}</b></div>
      <div class="stat hi"><small>From your campaign links</small><b>{{ sum.from_links }}</b></div>
      <div class="stat"><small>Clicked Sign up</small><b>{{ sum.signup_clicks }}</b></div>
      <div class="stat"><small>Signed in later</small><b>{{ sum.signed_in }}</b></div>
    </div>

    <div class="cols" *ngIf="sum">
      <div class="card"><h2>Top pages</h2>
        <div class="empty" *ngIf="!sum.top_pages.length">No visits yet.</div>
        <div class="line" *ngFor="let p of sum.top_pages"><span class="path">{{ p.path }}</span><span class="n">{{ plural(p.views, 'view', 'views') }} · {{ plural(p.visitors, 'person', 'people') }}</span></div>
      </div>
      <div class="card"><h2>Where they came from</h2>
        <div class="empty" *ngIf="!sum.sources.length">No visits yet.</div>
        <div class="line" *ngFor="let s of sum.sources"><span class="src">{{ s.source }}</span><span class="n">{{ s.visitors }}</span></div>
      </div>
    </div>

    <!-- campaign links -->
    <div class="card">
      <div class="row"><h2>Campaign links</h2><button type="button" class="b" (click)="openForm()">+ New link</button></div>
      <p class="muted">The purple link is for everyone: put it in every broadcast and you will see how many people open it. Make a separate link for a church you call or message one by one, to see when THAT church visits.</p>
      <div class="empty" *ngIf="!campaigns.length">No links yet. Press “New link”.</div>
      <div class="camp" *ngFor="let c of campaigns" [class.arch]="c.archived" [class.gen]="c.is_general">
        <div class="ctop">
          <div><b>{{ c.label }}</b> <span class="chip gen" *ngIf="c.is_general">Use for broadcasts</span> <span class="chip ok" *ngIf="c.signed_up">Signed up</span> <span class="chip warn" *ngIf="!c.signed_up && c.visitors">Visited, not signed up</span> <span class="chip" *ngIf="!c.visitors">No visit yet</span>
            <div class="muted" *ngIf="!c.is_general">{{ c.contact || 'no contact saved' }}<span *ngIf="c.note"> · {{ c.note }}</span></div><div class="muted" *ngIf="c.is_general">One link for everyone you message. {{ c.churches_signed_in || 0 }} church(es) signed in after using it.</div></div>
          <div class="nums"><b>{{ c.visitors }}</b> people · <b>{{ c.views }}</b> views<div class="muted" *ngIf="c.last_visit">last: {{ c.last_visit | date:'d MMM, h:mm a' }}</div></div>
        </div>
        <div class="links">
          <button type="button" class="b sec" (click)="copy(siteLink(c))">Copy website link</button>
          <button type="button" class="b sec" (click)="copy(appLink(c))">Copy sign-up link</button>
          <button type="button" class="b sec" (click)="copy(message(c))">Copy WhatsApp message</button>
          <button type="button" class="b sec" *ngIf="c.is_general" (click)="copy(smsMessage(c))">Copy SMS text</button>
          <button type="button" class="b sec" (click)="editCamp(c)">Edit</button>
        </div>
        <code class="url">{{ siteLink(c) }}</code>
      </div>
      <div class="ok" *ngIf="copied">Copied. Paste it into WhatsApp or SMS.</div>
    </div>

    <!-- visitors -->
    <div class="card">
      <div class="row"><h2>Recent visitors</h2>
        <label class="check"><input type="checkbox" [(ngModel)]="onlyLinks" (ngModelChange)="loadFeed(true)"> Only people from my campaign links</label></div>
      <div class="empty" *ngIf="loading && !feed.length">Loading…</div>
      <div class="empty" *ngIf="!loading && !feed.length">No visitors in this period.</div>
      <div class="vis" *ngFor="let v of feed" (click)="toggle(v)">
        <div class="vtop">
          <div>
            <b>{{ v.campaign || v.church || 'Anonymous visitor' }}</b>
            <span class="chip ok" *ngIf="v.signed_in">Signed in{{ v.church ? ' · ' + v.church : '' }}</span>
            <span class="chip warn" *ngIf="!v.signed_in && v.signup_clicks">Clicked Sign up</span>
            <div class="muted">{{ v.device || '—' }} · {{ v.os || '—' }} · {{ v.browser || '—' }}<span *ngIf="v.country"> · {{ v.country }}</span>
              <span *ngIf="v.referrer"> · from {{ host(v.referrer) }}</span></div>
          </div>
          <div class="nums">{{ v.views }} page{{ v.views === 1 ? '' : 's' }}<div class="muted">{{ v.last_seen | date:'d MMM, h:mm a' }}</div></div>
        </div>
        <div class="tl" *ngIf="open === v.visitor_id">
          <div class="muted" *ngIf="!timeline.length">Loading…</div>
          <div class="ev" *ngFor="let e of timeline"><span class="t">{{ e.created_at | date:'d MMM, h:mm:ss a' }}</span>
            <span class="chip" [class.ok]="e.ev === 'signin'" [class.warn]="e.ev.startsWith('click')">{{ evLabel(e.ev) }}</span>
            <span class="path">{{ e.path || '/' }}</span><span class="muted"> {{ e.site === 'app' ? '(app)' : '(website)' }}</span></div>
        </div>
      </div>
      <p class="more" *ngIf="feed.length && feed.length % 30 === 0"><button type="button" class="b sec" [disabled]="loading" (click)="loadFeed(false)">Load more</button></p>
    </div>

    <p class="muted foot">Visits are kept for 180 days. Add a short line about this to your Privacy Policy (see the install notes). People who turn on “Do Not Track” are not counted. Search-engine bots are ignored.</p>

    <!-- link form -->
    <div class="shade" *ngIf="form" (click)="form = null"></div>
    <div class="modal" *ngIf="form" role="dialog" aria-modal="true">
      <h2>{{ form.id ? 'Edit link' : 'New campaign link' }}</h2>
      <label>Name (church and pastor)</label>
      <input [(ngModel)]="form.label" maxlength="80" placeholder="e.g. Grace Chapel, Pastor Mensah">
      <label>Phone / WhatsApp you used (only you see this)</label>
      <input [(ngModel)]="form.contact" maxlength="40" placeholder="0244…">
      <label>Note (optional)</label>
      <input [(ngModel)]="form.note" maxlength="160" placeholder="e.g. called Friday, wants a demo">
      <label class="check" *ngIf="form.id && !isGeneral(form.id)"><input type="checkbox" [(ngModel)]="form.archived"> Archive this link</label>
      <div class="err" *ngIf="formError">{{ formError }}</div>
      <div class="actions"><button type="button" class="b sec" (click)="form = null">Cancel</button>
        <button type="button" class="b" [disabled]="saving || form.label.trim().length < 2" (click)="saveCamp()">{{ saving ? 'Saving…' : 'Save' }}</button></div>
    </div>
  </div>
  `,
  styles: [`
    .vz{padding:20px;max-width:1100px;margin:0 auto;box-sizing:border-box;font-size:14px;color:#1f2937;min-width:0;overflow-wrap:break-word}
    .top{display:flex;gap:12px;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;margin-bottom:14px}
    h1{margin:0 0 4px;font-size:22px} h2{margin:0 0 8px;font-size:16px} .sub,.muted{color:#6b7280;font-size:13px;margin:0}
    .seg{display:inline-flex;background:#f3f4f6;border-radius:999px;padding:3px}
    .seg button{border:0;background:transparent;padding:7px 14px;border-radius:999px;font-weight:600;cursor:pointer;color:#4b5563}
    .seg button.on{background:#5b2bb5;color:#fff}
    .stats{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin-bottom:14px}
    .stat{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:12px 14px} .stat small{display:block;color:#6b7280;font-size:12px}
    .stat b{font-size:24px;display:block;margin-top:2px} .stat.hi{border-color:#c4b5fd;background:#f5f3ff}
    .cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;margin-bottom:14px}
    .card{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:16px;margin-bottom:14px;min-width:0} .cols .card{margin-bottom:0}
    .row{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
    .line{display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-top:1px solid #f3f4f6} .path{font-family:ui-monospace,Menlo,monospace;font-size:12.5px;word-break:break-all}
    .n{color:#6b7280;white-space:nowrap;flex:0 0 auto} .line .path,.line .src{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}
    .b{background:#5b2bb5;color:#fff;border:0;border-radius:10px;padding:9px 14px;font-weight:600;cursor:pointer;font-size:13.5px}
    .b.sec{background:#fff;color:#374151;border:1px solid #d1d5db} .b:disabled{opacity:.5;cursor:not-allowed}
    .camp,.vis{border-top:1px solid #f3f4f6;padding:12px 0} .vis{cursor:pointer} .camp.arch{opacity:.55} .camp.gen{background:#f5f3ff;border:1px solid #ddd6fe;border-radius:12px;padding:12px 14px;margin-bottom:8px} .chip.gen{background:#ede9fe;color:#5b21b6}
    .ctop,.vtop{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;flex-wrap:wrap} .nums{text-align:right;color:#374151}
    .links{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 6px} .url{display:block;font-size:12px;color:#6b7280;word-break:break-all}
    .chip{display:inline-block;font-size:11.5px;font-weight:700;padding:2px 9px;border-radius:999px;background:#f3f4f6;color:#4b5563;margin-left:6px}
    .chip.ok{background:#d1fae5;color:#065f46} .chip.warn{background:#fef3c7;color:#92400e}
    .tl{margin-top:10px;background:#f9fafb;border-radius:10px;padding:10px 12px} .ev{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:4px 0} .t{color:#6b7280;font-size:12px;min-width:150px}
    .empty{padding:18px;text-align:center;color:#6b7280} .more{text-align:center;margin:12px 0 0} .foot{margin:6px 2px 24px}
    .err{background:#fee2e2;color:#991b1b;padding:9px 12px;border-radius:8px;margin:10px 0} .ok{background:#d1fae5;color:#065f46;padding:8px 12px;border-radius:8px;margin-top:8px}
    .check{display:flex;gap:8px;align-items:center;font-size:13px;cursor:pointer} .check input{width:auto}
    .shade{position:fixed;inset:0;background:rgba(17,24,39,.5);z-index:900}
    .modal{position:fixed;z-index:901;left:50%;top:50%;transform:translate(-50%,-50%);width:min(480px,calc(100% - 24px));max-height:calc(100vh - 24px);overflow-y:auto;background:#fff;border-radius:16px;padding:18px;box-sizing:border-box}
    .modal label:not(.check){display:block;font-size:13px;font-weight:600;margin:12px 0 4px} .modal input:not([type=checkbox]){width:100%;box-sizing:border-box;border:1px solid #d1d5db;border-radius:8px;padding:9px 10px;font:inherit}
    .actions{display:flex;gap:8px;justify-content:flex-end;margin-top:14px}
    @media(max-width:860px){.stats{grid-template-columns:repeat(2,minmax(0,1fr))}.cols{grid-template-columns:minmax(0,1fr)}.nums{text-align:left}.vz{padding:14px}}
    @media(max-width:520px){.line{flex-direction:column;gap:2px}.t{min-width:0;width:100%}.seg button{padding:7px 11px}}
  `],
})
export class VisitorsComponent implements OnInit {
  ranges = [{ l: 'Today', d: 1 }, { l: '7 days', d: 7 }, { l: '30 days', d: 30 }];
  days = 7; sum: Summary | null = null; feed: Visitor[] = []; campaigns: Campaign[] = [];
  loading = false; error = ''; onlyLinks = false; open: string | null = null; timeline: Ev[] = []; copied = false;
  form: { id: string | null; label: string; contact: string; note: string; archived: boolean } | null = null; formError = ''; saving = false;

  constructor(private supabase: SupabaseService) { }
  ngOnInit(): void { this.reload(); }

  setDays(d: number): void { this.days = d; this.reload(); }
  async reload(): Promise<void> {
    this.error = '';
    await Promise.all([this.loadSummary(), this.loadFeed(true), this.loadCampaigns()]);
  }
  private async rpc<T>(fn: string, args: any): Promise<T | null> {
    const { data, error } = await this.supabase.client.rpc(fn, args);
    if (error) { this.error = error.message?.includes('Not allowed') ? 'Only the super admin can see this page.' : (error.message || 'Something went wrong.'); return null; }
    return data as T;
  }
  async loadSummary(): Promise<void> { this.sum = await this.rpc<Summary>('admin_visitor_summary', { p_days: this.days }); }
  async loadCampaigns(): Promise<void> { this.campaigns = (await this.rpc<Campaign[]>('admin_list_campaigns', {})) || []; }
  async loadFeed(reset: boolean): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    const r = await this.rpc<Visitor[]>('admin_visitor_feed', { p_days: this.days, p_limit: 30, p_offset: reset ? 0 : this.feed.length, p_only_links: this.onlyLinks });
    this.feed = reset ? (r || []) : [...this.feed, ...(r || [])];
    this.loading = false;
  }
  async toggle(v: Visitor): Promise<void> {
    if (this.open === v.visitor_id) { this.open = null; return; }
    this.open = v.visitor_id; this.timeline = [];
    this.timeline = (await this.rpc<Ev[]>('admin_visitor_timeline', { p_visitor_id: v.visitor_id })) || [];
  }

  openForm(): void { this.form = { id: null, label: '', contact: '', note: '', archived: false }; this.formError = ''; }
  editCamp(c: Campaign): void { this.form = { id: c.id, label: c.label, contact: c.contact || '', note: c.note || '', archived: c.archived }; this.formError = ''; }
  async saveCamp(): Promise<void> {
    if (!this.form) return;
    this.saving = true; this.formError = '';
    const { data, error } = await this.supabase.client.rpc('admin_save_campaign', { p_id: this.form.id, p_label: this.form.label, p_contact: this.form.contact, p_note: this.form.note, p_archived: this.form.archived });
    this.saving = false;
    if (error || !data?.success) { this.formError = error?.message || data?.error || 'Could not save.'; return; }
    this.form = null; await this.loadCampaigns();
  }

  isGeneral(id: string): boolean { return !!this.campaigns.find(x => x.id === id && x.is_general); }
  smsMessage(c: Campaign): string { return `Churchmann: church management for members, tithes and SMS. Start free: ${this.siteLink(c)}`; }
  siteLink(c: Campaign): string { return `${SITE}/?ref=${c.code}`; }
  appLink(c: Campaign): string { return `${APP}/auth/signup?ref=${c.code}`; }
  message(c: Campaign): string { return `Good day. Here is Churchmann, church management software for members, tithes and SMS. You can look around and start free here: ${this.siteLink(c)}`; }
  async copy(text: string): Promise<void> {
    try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
    this.copied = true; setTimeout(() => (this.copied = false), 2500);
  }
  plural(n: number, one: string, many: string): string { return n + ' ' + (n === 1 ? one : many); }
  host(u: string): string { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } }
  evLabel(e: string): string { return ({ view: 'Viewed', click_signup: 'Clicked Sign up', click_signin: 'Clicked Sign in', signin: 'Signed in' } as any)[e] || e; }
}