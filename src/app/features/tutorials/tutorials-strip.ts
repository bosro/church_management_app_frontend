// src/app/features/tutorials/tutorials-strip.ts
// STANDALONE dashboard card: "Learn how Churchmann works" with the newest tutorials and a "View all" link.
// It hides itself when there are no tutorials, so it is safe to leave on every dashboard.
// Use inside any dashboard template:  <app-tutorials-strip></app-tutorials-strip>
// (import TutorialsStripComponent in that dashboard's module/component imports)
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { Tutorial, TutorialsService, tutorialThumb } from './tutorials.service';

@Component({
  selector: 'app-tutorials-strip',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
  <section class="ts" *ngIf="items.length">
    <div class="head"><div><h3>Learn how Churchmann works</h3><p>Short videos, 5 to 10 minutes each.</p></div>
      <a routerLink="/main/tutorials" class="all">View all tutorials →</a></div>
    <div class="row">
      <button type="button" class="c" *ngFor="let t of items" (click)="open(t)">
        <span class="th"><img *ngIf="thumb(t)" [src]="thumb(t)" alt="" loading="lazy"><i class="pl" aria-hidden="true">▶</i><em *ngIf="t.duration_label">{{ t.duration_label }}</em></span>
        <b>{{ t.title }}</b><small>{{ t.category }}</small>
      </button>
    </div>
  </section>
  `,
  styles: [`
    .ts{background:#fff;border:1px solid #e5e7eb;border-radius:16px;padding:16px;margin:0 0 18px}
    .head{display:flex;justify-content:space-between;gap:10px;align-items:flex-start;flex-wrap:wrap;margin-bottom:12px}
    h3{margin:0;font-size:16px;color:#111827} p{margin:2px 0 0;color:#6b7280;font-size:13px}
    .all{color:#5b2bb5;font-weight:700;font-size:13.5px;text-decoration:none}
    .row{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px}
    .c{display:grid;gap:4px;text-align:left;background:none;border:0;padding:0;cursor:pointer;font:inherit}
    .th{position:relative;display:flex;align-items:center;justify-content:center;aspect-ratio:16/9;background:#1f1147;border-radius:10px;overflow:hidden}
    .th img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
    .pl{position:relative;width:38px;height:38px;border-radius:50%;background:rgba(91,43,181,.92);color:#fff;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:14px;padding-left:2px}
    em{position:absolute;right:6px;bottom:6px;background:rgba(0,0,0,.75);color:#fff;font-size:11px;font-style:normal;font-weight:700;padding:1px 7px;border-radius:5px}
    .c b{font-size:13.5px;color:#111827;line-height:1.3} .c small{color:#6b7280;font-size:12px}
  `],
})
export class TutorialsStripComponent implements OnInit {
  items: Tutorial[] = [];
  constructor(private svc: TutorialsService, private router: Router) {}
  async ngOnInit(): Promise<void> { try { this.items = (await this.svc.list()).slice(0, 4); } catch { this.items = []; } }
  thumb = tutorialThumb;
  open(t: Tutorial): void { this.router.navigate(['/main/tutorials'], { queryParams: { watch: t.id } }); }
}
