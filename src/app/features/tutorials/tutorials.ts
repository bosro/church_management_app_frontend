// src/app/features/tutorials/tutorials.ts
// STANDALONE page "Tutorials" for church admins, staff and members: watch how the app works.
// Route (features-routing.module.ts):  { path: 'tutorials', loadComponent: () => import('./tutorials/tutorials').then(m => m.TutorialsComponent) },
// Sidebar item (every signed-in role):  { icon: 'ri-play-circle-line', label: 'Tutorials', route: '/main/tutorials', active: false },
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { PageShellComponent } from '../../shared/page-shell/page-shell';
import { Tutorial, TutorialsService, tutorialThumb } from './tutorials.service';

@Component({
  selector: 'app-tutorials',
  standalone: true,
  imports: [CommonModule, FormsModule, PageShellComponent],
  template: `
  <app-page-shell>
  <div class="tp">
    <h1>Tutorials</h1>
    <p class="sub">Short videos that show you how to use Churchmann. Pick one and press play.</p>

    <div class="bar" *ngIf="list.length">
      <input type="search" [(ngModel)]="search" placeholder="Search tutorials">
      <div class="chips">
        <button type="button" [class.on]="cat === ''" (click)="cat = ''">All</button>
        <button type="button" *ngFor="let c of cats" [class.on]="cat === c" (click)="cat = c">{{ c }}</button>
      </div>
    </div>

    <div class="empty" *ngIf="loading">Loading…</div>
    <div class="err" *ngIf="error">{{ error }}</div>
    <div class="empty" *ngIf="!loading && !error && !list.length">No tutorials yet. They will appear here as soon as we add them.</div>
    <div class="empty" *ngIf="list.length && !shown.length">Nothing matches your search.</div>

    <div class="grid">
      <button type="button" class="card" *ngFor="let t of shown" (click)="play(t)">
        <div class="thumb">
          <img *ngIf="thumb(t)" [src]="thumb(t)" alt="" loading="lazy">
          <div class="ph" *ngIf="!thumb(t)">▶</div>
          <span class="dur" *ngIf="t.duration_label">{{ t.duration_label }}</span>
          <span class="play" aria-hidden="true">▶</span>
        </div>
        <div class="body"><span class="cat">{{ t.category }}</span><b>{{ t.title }}</b><span class="desc" *ngIf="t.description">{{ t.description }}</span></div>
      </button>
    </div>

    <!-- player -->
    <div class="shade" *ngIf="cur" (click)="closePlayer()"></div>
    <div class="modal" *ngIf="cur" role="dialog" aria-modal="true">
      <div class="mhead"><b>{{ cur.title }}</b><button type="button" class="x" aria-label="Close" (click)="closePlayer()">&times;</button></div>
      <div class="frame" *ngIf="embed">
        <iframe [src]="embed" title="Tutorial video" allow="accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
      </div>
      <video *ngIf="cur.video_kind === 'file'" class="frame vid" [src]="cur.video_url" controls playsinline autoplay></video>
      <div class="other" *ngIf="cur.video_kind === 'link'"><a class="go" [href]="cur.video_url" target="_blank" rel="noopener noreferrer">Open the tutorial ↗</a></div>
      <p class="mdesc" *ngIf="cur.description">{{ cur.description }}</p>
      <a class="ytl" *ngIf="cur.video_kind === 'youtube'" [href]="cur.video_url" target="_blank" rel="noopener noreferrer">Open on YouTube</a>
    </div>
  </div>
  </app-page-shell>
  `,
  styles: [`
    .tp{padding:20px;max-width:1100px;margin:0 auto;box-sizing:border-box;width:100%}
    h1{margin:0 0 4px;font-size:22px;color:#111827} .sub{margin:0 0 16px;color:#6b7280;font-size:14px}
    .bar{display:flex;flex-direction:column;gap:10px;margin-bottom:16px}
    .bar input{max-width:380px;border:1px solid #d1d5db;border-radius:10px;padding:10px 12px;font:inherit;box-sizing:border-box;width:100%}
    .chips{display:flex;gap:6px;flex-wrap:wrap} .chips button{border:0;background:#f3f4f6;color:#374151;padding:7px 14px;border-radius:999px;font-weight:600;font-size:13px;cursor:pointer}
    .chips button.on{background:#5b2bb5;color:#fff}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px}
    .card{display:block;text-align:left;background:#fff;border:1px solid #e5e7eb;border-radius:14px;overflow:hidden;padding:0;cursor:pointer;font:inherit}
    .card:hover{box-shadow:0 6px 18px rgba(91,43,181,.14);border-color:#c4b5fd}
    .thumb{position:relative;aspect-ratio:16/9;background:#1f1147;display:flex;align-items:center;justify-content:center}
    .thumb img{width:100%;height:100%;object-fit:cover;display:block} .ph{color:#c4b5fd;font-size:34px}
    .play{position:absolute;width:48px;height:48px;border-radius:50%;background:rgba(91,43,181,.92);color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px;padding-left:3px}
    .dur{position:absolute;right:8px;bottom:8px;background:rgba(0,0,0,.75);color:#fff;font-size:12px;font-weight:700;padding:2px 8px;border-radius:6px}
    .body{padding:12px 14px;display:grid;gap:4px} .cat{color:#5b2bb5;font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}
    .body b{font-size:15px;color:#111827} .desc{color:#6b7280;font-size:13px;line-height:1.4}
    .empty{padding:28px;text-align:center;color:#6b7280} .err{background:#fee2e2;color:#991b1b;padding:9px 12px;border-radius:8px;margin:8px 0}
    .shade{position:fixed;inset:0;background:rgba(17,24,39,.7);z-index:900}
    .modal{position:fixed;z-index:901;left:50%;top:50%;transform:translate(-50%,-50%);width:min(900px,calc(100% - 20px));max-height:calc(100vh - 20px);overflow-y:auto;background:#fff;border-radius:16px;padding:14px;box-sizing:border-box}
    .mhead{display:flex;justify-content:space-between;gap:10px;align-items:center;margin-bottom:10px} .mhead b{font-size:16px}
    .x{border:0;background:#f3f4f6;width:34px;height:34px;border-radius:50%;font-size:22px;cursor:pointer;flex:0 0 auto}
    .frame{position:relative;width:100%;aspect-ratio:16/9;background:#000;border-radius:10px;overflow:hidden} .frame iframe{position:absolute;inset:0;width:100%;height:100%;border:0} .vid{display:block}
    .other{padding:24px;text-align:center} .go{background:#5b2bb5;color:#fff;text-decoration:none;font-weight:700;padding:11px 20px;border-radius:999px}
    .mdesc{color:#374151;font-size:14px;line-height:1.5;margin:12px 2px 4px} .ytl{color:#5b2bb5;font-weight:600;font-size:13px;text-decoration:none}
  `],
})
export class TutorialsComponent implements OnInit {
  list: Tutorial[] = []; loading = true; error = ''; search = ''; cat = '';
  cur: Tutorial | null = null; embed: SafeResourceUrl | null = null;

  constructor(private svc: TutorialsService, private san: DomSanitizer, private route: ActivatedRoute) {}

  async ngOnInit(): Promise<void> {
    try { this.list = await this.svc.list(); } catch (e: any) { this.error = e?.message || 'Could not load tutorials.'; }
    this.loading = false;
    const want = this.route.snapshot.queryParamMap.get('watch');      // the dashboard strip opens a video directly
    const t = want ? this.list.find((x) => x.id === want) : null;
    if (t) this.play(t);
  }

  get cats(): string[] { return Array.from(new Set(this.list.map((t) => t.category).filter(Boolean))); }
  get shown(): Tutorial[] {
    const q = this.search.trim().toLowerCase();
    return this.list.filter((t) => (!this.cat || t.category === this.cat) && (!q || (t.title + ' ' + (t.description || '') + ' ' + t.category).toLowerCase().includes(q)));
  }
  thumb = tutorialThumb;

  play(t: Tutorial): void {
    this.cur = t; this.embed = null;
    // the address is built here from a checked video id, never taken as typed
    if (t.video_kind === 'youtube' && t.video_id && /^[A-Za-z0-9_-]{11}$/.test(t.video_id))
      this.embed = this.san.bypassSecurityTrustResourceUrl(`https://www.youtube-nocookie.com/embed/${t.video_id}?rel=0&modestbranding=1&autoplay=1`);
    else if (t.video_kind === 'vimeo' && t.video_id && /^\d{6,12}$/.test(t.video_id))
      this.embed = this.san.bypassSecurityTrustResourceUrl(`https://player.vimeo.com/video/${t.video_id}?autoplay=1`);
    this.svc.viewed(t.id);
  }
  closePlayer(): void { this.cur = null; this.embed = null; }
}
