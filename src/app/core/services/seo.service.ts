// src/app/core/services/seo.service.ts
// Sets the page title, description, canonical and robots tags per route.
// Add `data: { seo: { title, description, index } }` to a route. Routes without it are left alone,
// except everything under /main/** and /public/** which is always set to noindex.
import { Injectable } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';

export interface RouteSeo { title?: string; description?: string; index?: boolean; }

const ORIGIN = 'https://web.churchmann.org';

@Injectable({ providedIn: 'root' })
export class SeoService {
  private defTitle = '';
  private defDesc = '';

  constructor(private router: Router, private title: Title, private meta: Meta) {
    // remember the tags from index.html so routes without their own can fall back to them
    this.defTitle = this.title.getTitle();
    this.defDesc = this.meta.getTag('name="description"')?.content ?? '';
    this.router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => this.apply(e.urlAfterRedirects));
  }

  /** Call from a component (e.g. a church website page) that sets its own tags. */
  set(seo: RouteSeo & { image?: string }, path?: string): void {
    const url = ORIGIN + (path ?? this.router.url.split('?')[0].split('#')[0]);
    const t = seo.title || this.defTitle;
    const d = seo.description || this.defDesc;
    if (t) {
      this.title.setTitle(t);
      this.meta.updateTag({ property: 'og:title', content: t });
      this.meta.updateTag({ name: 'twitter:title', content: t });
    }
    if (d) {
      this.meta.updateTag({ name: 'description', content: d });
      this.meta.updateTag({ property: 'og:description', content: d });
      this.meta.updateTag({ name: 'twitter:description', content: d });
    }
    if (seo.image) {
      this.meta.updateTag({ property: 'og:image', content: seo.image });
      this.meta.updateTag({ name: 'twitter:image', content: seo.image });
    }
    this.meta.updateTag({ property: 'og:url', content: url });
    this.meta.updateTag({ name: 'robots', content: seo.index === false ? 'noindex, nofollow' : 'index, follow' });
    if (seo.index === false) document.querySelector('link[rel="canonical"]')?.remove();
    else this.canonical(url);
  }

  private apply(url: string): void {
    const path = url.split('?')[0].split('#')[0];
    let r: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
    let seo: RouteSeo | undefined;
    while (r) { if (r.data && r.data['seo']) seo = r.data['seo']; r = r.firstChild; }

    if (seo) { this.set(seo, path); return; }
    if (path.startsWith('/main') || path.startsWith('/public') || path.startsWith('/unauthorized') || path.startsWith('/account-paused')) {
      this.set({ index: false }, path);
    }
  }

  private canonical(url: string): void {
    let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.appendChild(link); }
    link.href = url;
  }
}
