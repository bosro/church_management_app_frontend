// src/app/shared/page-shell/page-shell.ts
// STANDALONE wrapper that gives a page the same frame as the rest of your screens:
// fixed sidebar on the left + top header + padded body. Wrap a page's template in <app-page-shell> ... </app-page-shell>
// and add PageShellComponent to that page's `imports`. (Your older pages repeat this frame in their own html.)
import { Component } from '@angular/core';
import { SharedModule } from '../shared-module';

@Component({
  selector: 'app-page-shell',
  standalone: true,
  imports: [SharedModule],
  template: `
    <div class="dashboard-layout">
      <app-sidebar></app-sidebar>
      <div class="dashboard-content">
        <app-header></app-header>
        <div class="dashboard-body"><ng-content></ng-content></div>
      </div>
    </div>
  `,
  styles: [`
    .dashboard-layout { display: flex; min-height: 100vh; background: #f9fafb; }
    .dashboard-content { margin-left: 280px; flex: 1; display: flex; flex-direction: column; min-width: 0; width: calc(100% - 280px); }
    .dashboard-body { flex: 1; padding: 2rem; overflow-y: auto; }
    @media (max-width: 768px) {
      .dashboard-content { margin-left: 0; width: 100%; }
      .dashboard-body { padding: 1rem; }
    }
  `],
})
export class PageShellComponent {}
