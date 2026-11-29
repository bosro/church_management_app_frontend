// src/app/features/public/public-prayer/public-prayer.ts
// STANDALONE public page (no sign-in): visitors and members who have not signed up send a prayer request to a church.
// Opened from the link in Prayer requests:   https://web.churchmann.org/public/prayer/<code>
// Route (public.module.ts, inside `routes`):  { path: 'prayer/:code', loadComponent: () => import('./public-prayer/public-prayer').then(m => m.PublicPrayerComponent) },
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { SupabaseService } from '../../../core/services/supabase';

@Component({
  selector: 'app-public-prayer',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div class="wrap">
    <div class="card">
      <div class="state" *ngIf="state === 'loading'">Loading…</div>
      <div class="state" *ngIf="state === 'missing'"><h1>Link not found</h1><p>This prayer link is not valid. Please ask your church for the link again.</p></div>
      <div class="state" *ngIf="state === 'off'"><h1>{{ church }}</h1><p>This prayer link is switched off at the moment. Please contact your church directly.</p></div>

      <ng-container *ngIf="state === 'form'">
        <p class="eyebrow">{{ church }}</p>
        <h1>Send a prayer request</h1>
        <p class="sub">Share what you would like us to pray about. Only the pastors and leaders of {{ church }} will read it. You do not need an account.</p>

        <form (ngSubmit)="send()">
          <label>What would you like us to pray about?</label>
          <textarea name="request" [(ngModel)]="request" rows="5" maxlength="2000" required placeholder="Type your request…"></textarea>
          <div class="count">{{ request.length }}/2000</div>

          <div class="two">
            <div><label>Your name <span class="opt">(optional)</span></label><input name="name" [(ngModel)]="name" maxlength="80" autocomplete="name" [disabled]="anonymous"></div>
            <div><label>Phone / WhatsApp <span class="opt">(optional)</span></label><input name="phone" [(ngModel)]="phone" maxlength="20" inputmode="tel" autocomplete="tel" placeholder="0244 000 000" [disabled]="anonymous"></div>
          </div>
          <p class="hint" *ngIf="!anonymous">Add a phone number if you would like the pastors to call or message you back.</p>

          <label>Topic</label>
          <select name="cat" [(ngModel)]="category">
            <option *ngFor="let c of categories" [value]="c.key">{{ c.label }}</option>
          </select>

          <label class="check"><input type="checkbox" name="anon" [(ngModel)]="anonymous" (ngModelChange)="onAnon()"> Send anonymously (do not share my name or phone)</label>

          <!-- hidden field for bots: people never see or fill it -->
          <div class="hp" aria-hidden="true"><label>Website</label><input name="website" [(ngModel)]="website" tabindex="-1" autocomplete="off"></div>

          <div class="err" *ngIf="error">{{ error }}</div>
          <button type="submit" class="go" [disabled]="busy || request.trim().length < 5">{{ busy ? 'Sending…' : 'Send prayer request' }}</button>
        </form>
      </ng-container>

      <div class="state done" *ngIf="state === 'done'">
        <div class="tick">✓</div>
        <h1>Thank you</h1>
        <p>Your request has been sent to {{ church }}. We are praying with you.</p>
        <button type="button" class="go sec" (click)="again()">Send another request</button>
      </div>
    </div>
    <p class="foot">Powered by Churchmann</p>
  </div>
  `,
  styles: [`
    :host{display:block;min-height:100vh;background:#f5f3ff}
    .wrap{max-width:560px;margin:0 auto;padding:22px 16px 40px;box-sizing:border-box}
    .card{background:#fff;border-radius:18px;padding:22px;box-shadow:0 6px 24px rgba(91,43,181,.10)}
    .eyebrow{margin:0 0 4px;color:#5b2bb5;font-weight:700;font-size:13px;text-transform:uppercase;letter-spacing:.05em}
    h1{margin:0 0 6px;font-size:22px;color:#111827} .sub{color:#6b7280;font-size:14px;margin:0 0 14px;line-height:1.5}
    label{display:block;font-size:13px;font-weight:600;color:#374151;margin:12px 0 4px} .opt{font-weight:400;color:#9ca3af}
    textarea,input:not([type=checkbox]),select{width:100%;box-sizing:border-box;border:1px solid #d1d5db;border-radius:10px;padding:10px 12px;font:inherit;font-size:16px;background:#fff}
    input:disabled{background:#f3f4f6;color:#9ca3af}
    .two{display:grid;grid-template-columns:1fr 1fr;gap:12px} @media(max-width:520px){.two{grid-template-columns:1fr}}
    .count{text-align:right;color:#9ca3af;font-size:12px} .hint{color:#6b7280;font-size:12.5px;margin:6px 0 0}
    .check{display:flex;gap:8px;align-items:center;font-weight:500;margin-top:16px;cursor:pointer} .check input{width:auto}
    .hp{position:absolute;left:-9999px;height:0;overflow:hidden}
    .go{display:block;width:100%;margin-top:16px;background:#5b2bb5;color:#fff;border:0;border-radius:999px;padding:13px;font-size:16px;font-weight:700;cursor:pointer}
    .go:disabled{opacity:.5;cursor:not-allowed} .go.sec{background:#fff;color:#5b2bb5;border:1px solid #c4b5fd}
    .err{background:#fee2e2;color:#991b1b;padding:9px 12px;border-radius:8px;margin-top:12px;font-size:14px}
    .state{text-align:center;padding:18px 4px;color:#4b5563} .tick{width:56px;height:56px;border-radius:50%;background:#d1fae5;color:#065f46;font-size:28px;line-height:56px;margin:0 auto 10px}
    .foot{text-align:center;color:#9ca3af;font-size:12px;margin-top:14px}
  `],
})
export class PublicPrayerComponent implements OnInit {
  state: 'loading' | 'form' | 'missing' | 'off' | 'done' = 'loading';
  church = ''; code = '';
  request = ''; name = ''; phone = ''; category = 'general'; anonymous = false; website = '';
  busy = false; error = '';
  categories = [
    { key: 'general', label: 'General' }, { key: 'healing', label: 'Healing' }, { key: 'family', label: 'Family' },
    { key: 'finance', label: 'Finances / work' }, { key: 'guidance', label: 'Guidance' },
    { key: 'thanksgiving', label: 'Thanksgiving' }, { key: 'other', label: 'Other' },
  ];

  constructor(private route: ActivatedRoute, private supabase: SupabaseService) {}

  async ngOnInit(): Promise<void> {
    this.code = (this.route.snapshot.paramMap.get('code') || '').trim();
    try {
      const { data, error } = await this.supabase.client.rpc('get_public_prayer_church', { p_code: this.code });
      if (error || !data?.found) { this.state = 'missing'; return; }
      this.church = data.church_name || 'your church';
      this.state = data.enabled ? 'form' : 'off';
    } catch { this.state = 'missing'; }
  }

  onAnon(): void { if (this.anonymous) { this.name = ''; this.phone = ''; } }

  async send(): Promise<void> {
    if (this.busy || this.request.trim().length < 5) return;
    this.busy = true; this.error = '';
    try {
      const { data, error } = await this.supabase.client.rpc('submit_public_prayer', {
        p_code: this.code, p_name: this.name, p_phone: this.phone, p_request: this.request,
        p_category: this.category, p_anonymous: this.anonymous, p_website: this.website,
      });
      if (error || !data?.success) { this.error = error?.message || data?.message || 'Could not send. Please try again.'; }
      else { this.state = 'done'; }
    } catch { this.error = 'Could not send. Please check your internet and try again.'; }
    this.busy = false;
  }

  again(): void { this.request = ''; this.error = ''; this.state = 'form'; }
}
