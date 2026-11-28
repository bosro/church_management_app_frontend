import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Location } from '@angular/common';
import { SeoService } from '../../../core/services/seo.service';
import { SupabaseService } from '../../../core/services/supabase';
import { WebSermon, WebSermonsService } from '../../web-sermons/web-sermons.service';
import { SAMPLE_CREDITS, SAMPLE_SITE, SAMPLE_SERMONS } from '../sample-site';


/** Address that shows the built-in example website (reserved, so no church can claim it). */
export const SAMPLE_SLUG = 'sample-church';

@Component({
  selector: 'app-church-site',
  standalone: false,
  templateUrl: './church-site.html',
})
export class ChurchSite implements OnInit, OnDestroy {
  loading = true;
  notFound = false;
  isSample = false;
  slug = '';
  sermons: WebSermon[] = [];
  sermonTotal = 0;
  credits = SAMPLE_CREDITS;
  site: any = null;
  c: any = {};
  private robotsMeta: HTMLMetaElement | null = null;
  private ldScript: HTMLScriptElement | null = null;

  constructor(private route: ActivatedRoute, private supabase: SupabaseService, private seo: SeoService,
              private router: Router, private location: Location, private sermonsSvc: WebSermonsService) {}

  /** play the silent teaser while the pointer is over the card (or on touch) */
  teaser(ev: Event, play: boolean): void {
    const v = (ev.currentTarget as HTMLElement).querySelector('video');
    if (!v) return;
    if (play) { v.currentTime = 0; v.play().catch(() => {}); } else { v.pause(); }
  }

  /** Back to the editor inside the app (same tab) so the sign-in is kept. Falls back to the editor if opened directly. */
  goBack(): void {
    if (window.history.length > 1) this.location.back();
    else this.router.navigate(['/website-builder']);
  }

  async ngOnInit() {
    const slug = (this.route.snapshot.paramMap.get('slug') || '').toLowerCase();
    this.slug = slug;

    if (slug === SAMPLE_SLUG) {
      this.isSample = true;
      this.loading = false;
      this.site = SAMPLE_SITE;
      this.c = SAMPLE_SITE.content;
      this.sermons = SAMPLE_SERMONS.slice(0, 3) as WebSermon[]; this.sermonTotal = SAMPLE_SERMONS.length;
      document.title = 'Sample church website – Churchmann';
      // the example page should not appear in Google
      this.robotsMeta = document.createElement('meta');
      this.robotsMeta.name = 'robots';
      this.robotsMeta.content = 'noindex, nofollow';
      document.head.appendChild(this.robotsMeta);
      return;
    }

    const { data } = await this.supabase.client.rpc('get_public_site', { p_slug: slug });
    this.loading = false;
    if (!data) { this.notFound = true; return; }
    this.site = data;
    this.c = data.content || {};
    this.applySeo(slug);
    // latest sermons (failure here must never break the page)
    this.sermonsSvc.publicList(slug, 3, 0).then((r) => { if (r) { this.sermons = r.items; this.sermonTotal = r.total; } }).catch(() => {});
  }

  /** Google-friendly title, description, share image and structured data for a published church website. */
  private applySeo(slug: string): void {
    const name = this.site.church_name;
    const description = String(this.c.tagline || this.c.about || `Welcome to ${name}.`).replace(/\s+/g, ' ').trim().slice(0, 155);
    this.seo.set({
      title: `${name}${this.c.tagline ? ' – ' + this.c.tagline : ''}`,
      description,
      image: this.c.hero_image || this.site.logo_url || undefined,
      index: true,
    }, '/' + slug);

    const same = [this.c.facebook, this.c.instagram, this.c.youtube].filter((x: string) => /^https?:\/\//i.test(x || ''));
    const ld: any = { '@context': 'https://schema.org', '@type': 'Church', name, url: 'https://web.churchmann.org/' + slug, description };
    if (this.c.address) ld.address = this.c.address;
    if (this.c.phone) ld.telephone = this.c.phone;
    if (this.c.email) ld.email = this.c.email;
    if (this.c.hero_image || this.site.logo_url) ld.image = this.c.hero_image || this.site.logo_url;
    if (same.length) ld.sameAs = same;
    this.ldScript = document.createElement('script');
    this.ldScript.type = 'application/ld+json';
    this.ldScript.text = JSON.stringify(ld);
    document.head.appendChild(this.ldScript);
  }

  ngOnDestroy() { this.robotsMeta?.remove(); this.ldScript?.remove(); }

  get color(): string { return this.c.color || '#4f46e5'; }
  initials(name: string): string {
    return String(name || '').replace(/^(rev\.?|pastor|elder|sis\.?|bro\.?|dr\.?|apostle|prophet)\s+/i, '')
      .split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  }
  mapUrl(): string { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(this.c.address || ''); }
  wa(): string { return 'https://wa.me/' + String(this.c.phone || '').replace(/\D/g, ''); }
}
