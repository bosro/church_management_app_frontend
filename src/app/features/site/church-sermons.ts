// src/app/features/site/church-sermons.ts
// STANDALONE public page: every sermon of a church website  ->  /<church-address>/sermons
// Search, filter by series, "Load more". Cards open the full sermon on YouTube.
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SupabaseService } from '../../core/services/supabase';
import { SeoService } from '../../core/services/seo.service';
import { WebSermon, WebSermonsService } from '../web-sermons/web-sermons.service';
import { SAMPLE_SITE, SAMPLE_SERMONS } from './sample-site';

const SAMPLE_SLUG = 'sample-church';
const PAGE = 12;

@Component({
  selector: 'app-church-sermons',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
  <div class="pg" [style.--c]="color">
    <header class="hd">
      <a class="back" [routerLink]="['/', slug]">&larr; {{ churchName || 'Back to website' }}</a>
      <h1>Sermons</h1>
      <p class="sub" *ngIf="total !== null">{{ total }} sermon{{ total === 1 ? '' : 's' }}<span *ngIf="activeSeries"> in “{{ activeSeries }}”</span></p>
    </header>

    <div class="notfound" *ngIf="notFound"><h2>This page isn’t available</h2><p>The church website may not be published yet.</p></div>

    <ng-container *ngIf="!notFound">
      <div class="tools">
        <input type="search" [(ngModel)]="search" (ngModelChange)="onSearch()" placeholder="Search by title, speaker or series">
      </div>
      <div class="chips" *ngIf="series.length">
        <button type="button" [class.on]="!activeSeries" (click)="pickSeries(null)">All</button>
        <button type="button" *ngFor="let s of series" [class.on]="activeSeries === s" (click)="pickSeries(s)">{{ s }}</button>
      </div>

      <div class="empty" *ngIf="loading && !items.length">Loading…</div>
      <div class="empty" *ngIf="!loading && !items.length">No sermons found.</div>

      <div class="grid">
        <a class="sm" *ngFor="let s of items" [href]="s.youtube_url" target="_blank" rel="noopener" (mouseenter)="teaser($event, true)" (mouseleave)="teaser($event, false)" (touchstart)="teaser($event, true)">
          <div class="th"><img [src]="s.thumbnail_url" [alt]="s.title" loading="lazy"><video *ngIf="s.teaser_url" [src]="s.teaser_url" muted loop playsinline preload="none"></video><span class="play" aria-hidden="true">&#9654;</span></div>
          <div class="tx"><b>{{ s.title }}</b>
            <small>{{ s.sermon_date | date:'d MMM y' }}<span *ngIf="s.speaker"> · {{ s.speaker }}</span></small>
            <span class="ser" *ngIf="s.series">{{ s.series }}</span>
            <p *ngIf="s.description">{{ s.description }}</p></div>
        </a>
      </div>
      <p class="more" *ngIf="items.length < (total || 0)"><button type="button" [disabled]="loading" (click)="load(false)">{{ loading ? 'Loading…' : 'Load more' }}</button></p>
    </ng-container>
  </div>
  `,
  styles: [`
    .pg{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1f2937;max-width:1100px;margin:0 auto;padding:20px 16px 48px;box-sizing:border-box;line-height:1.5}
    .back{color:var(--c);font-weight:600;text-decoration:none;font-size:14px;display:inline-block;margin-bottom:10px}
    h1{margin:0;font-size:clamp(26px,6vw,36px);color:var(--c)} .sub{color:#6b7280;margin:4px 0 16px}
    .tools input{width:100%;max-width:440px;box-sizing:border-box;border:1px solid #d1d5db;border-radius:999px;padding:11px 16px;font:inherit}
    .chips{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 4px}
    .chips button{border:1px solid #e5e7eb;background:#fff;border-radius:999px;padding:7px 14px;cursor:pointer;font:inherit;font-size:13.5px}
    .chips button.on{background:var(--c);border-color:var(--c);color:#fff}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:18px;margin-top:18px}
    .sm{display:block;color:inherit;text-decoration:none;background:#fff;border:1px solid #e5e7eb;border-radius:14px;overflow:hidden;transition:transform .15s,box-shadow .15s}
    .sm:hover{transform:translateY(-3px);box-shadow:0 10px 24px #0001}
    .th{position:relative;aspect-ratio:16/9;background:#111827}
    .th img,.th video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
    .play{position:absolute;right:10px;bottom:10px;width:40px;height:40px;border-radius:50%;background:#fffd;color:var(--c);display:flex;align-items:center;justify-content:center;padding-left:3px}
    .tx{padding:12px 14px 16px} .tx b{display:block;line-height:1.3;margin-bottom:2px} .tx small{color:#6b7280;display:block}
    .ser{display:inline-block;margin-top:6px;font-size:11.5px;font-weight:700;color:var(--c);background:#f3f4f6;border-radius:999px;padding:2px 10px}
    .tx p{margin:8px 0 0;font-size:13.5px;color:#4b5563;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
    .more{text-align:center;margin-top:22px} .more button{background:var(--c);color:#fff;border:0;border-radius:999px;padding:12px 28px;font-weight:700;cursor:pointer;font:inherit}
    .empty,.notfound{text-align:center;color:#6b7280;padding:40px 10px}
  `],
})
export class ChurchSermonsComponent implements OnInit {
  slug = ''; churchName = ''; color = '#4f46e5';
  items: WebSermon[] = []; total: number | null = null; series: string[] = [];
  search = ''; activeSeries: string | null = null; loading = false; notFound = false;
  private timer: any;

  constructor(private route: ActivatedRoute, private supabase: SupabaseService, private svc: WebSermonsService, private seo: SeoService) {}

  async ngOnInit(): Promise<void> {
    this.slug = (this.route.snapshot.paramMap.get('slug') || '').toLowerCase();
    if (this.slug === SAMPLE_SLUG) { this.churchName = SAMPLE_SITE.church_name; this.color = SAMPLE_SITE.content.color; }
    else {
      const { data } = await this.supabase.client.rpc('get_public_site', { p_slug: this.slug });
      if (!data) { this.notFound = true; return; }
      this.churchName = data.church_name; this.color = data.color || data.content?.color || this.color;
    }
    this.seo.set({ title: `Sermons | ${this.churchName}`, description: `Watch sermons from ${this.churchName}. Browse recent messages, series and speakers.`, index: this.slug !== SAMPLE_SLUG }, `/${this.slug}/sermons`);
    this.load(true);
  }

  onSearch(): void { clearTimeout(this.timer); this.timer = setTimeout(() => this.load(true), 300); }
  pickSeries(s: string | null): void { this.activeSeries = s; this.load(true); }

  async load(reset: boolean): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    try {
      if (this.slug === SAMPLE_SLUG) { this.sampleLoad(); }
      else {
        const r = await this.svc.publicList(this.slug, PAGE, reset ? 0 : this.items.length, this.search.trim() || null, this.activeSeries);
        if (!r) { this.notFound = true; }
        else { this.items = reset ? r.items : [...this.items, ...r.items]; this.total = r.total; if (reset && !this.activeSeries && !this.search.trim()) this.series = r.series; }
      }
    } catch { /* show whatever we already have */ }
    this.loading = false;
  }

  private sampleLoad(): void {
    const q = this.search.trim().toLowerCase();
    const all = (SAMPLE_SERMONS as WebSermon[]).filter((s) => (!this.activeSeries || s.series === this.activeSeries) &&
      (!q || [s.title, s.speaker, s.series].some((x) => (x || '').toLowerCase().includes(q))));
    this.items = all; this.total = all.length;
    this.series = Array.from(new Set((SAMPLE_SERMONS as WebSermon[]).map((s) => s.series as string)));
  }

  teaser(ev: Event, play: boolean): void {
    const v = (ev.currentTarget as HTMLElement).querySelector('video'); if (!v) return;
    if (play) { v.currentTime = 0; v.play().catch(() => {}); } else v.pause();
  }
}
