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
  menuOpen = false;
  activeLeader: any = null;
  private dots: Record<string, number> = {};
  dotList = [0, 1, 2, 3];
  private fontsLink: HTMLLinkElement | null = null;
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
    // fonts used by the website design (the page still works if they cannot load)
    if (!document.getElementById('cs-fonts')) {
      this.fontsLink = document.createElement('link');
      this.fontsLink.id = 'cs-fonts';
      this.fontsLink.rel = 'stylesheet';
      this.fontsLink.href = 'https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;700&family=Oswald:wght@500;600&family=Space+Mono&display=swap';
      document.head.appendChild(this.fontsLink);
    }
    document.documentElement.style.scrollBehavior = 'smooth';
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

  ngOnDestroy() {
    this.robotsMeta?.remove(); this.ldScript?.remove(); this.fontsLink?.remove();
    document.documentElement.style.scrollBehavior = '';
  }

  // ---------- design helpers ----------
  /** photos of the church: the gallery first, then the banner */
  get gallery(): string[] { return (this.c.gallery || []).filter((g: string) => !!g); }
  get firstService(): any { return this.c.services?.length ? this.c.services[0] : null; }
  imgBg(u: string): string { return `url("${String(u || '').replace(/"/g, '%22')}") center/cover`; }

  /** banner: the church photo under a wash of its brand colour (or a plain brand gradient) */
  get heroBg(): string {
    if (!this.c.hero_image) return `linear-gradient(160deg, color-mix(in srgb, ${this.color} 92%, #000), #0b0b14)`;
    return `linear-gradient(180deg, color-mix(in srgb, ${this.color} 40%, transparent), color-mix(in srgb, ${this.color} 82%, transparent)), ${this.imgBg(this.c.hero_image)}, ${this.color}`;
  }
  get aboutBg(): string {
    const photo = this.gallery[1] || this.gallery[0] || this.c.hero_image;
    if (!photo) return `linear-gradient(160deg, color-mix(in srgb, ${this.color} 70%, #000), #0b0b14)`;
    return `linear-gradient(rgba(0,0,0,.52), rgba(0,0,0,.52)), ${this.imgBg(photo)}, #111`;
  }
  /** picture beside the leaders list: the leader you point at, else a church photo */
  get leaderPhoto(): string | null {
    const p = this.activeLeader?.photo || this.gallery[2] || this.gallery[0] || this.c.hero_image;
    return p ? this.imgBg(p) : null;
  }
  /** a service card: a church photo when there is one, otherwise a shade of the brand colour */
  cardBg(i: number): string {
    const g = this.gallery;
    if (g.length) return this.imgBg(g[i % g.length]);
    const a = [88, 70, 55, 78][i % 4], b = [32, 20, 45, 26][i % 4];
    return `linear-gradient(160deg, color-mix(in srgb, ${this.color} ${a}%, #fff), color-mix(in srgb, ${this.color} ${b}%, #000))`;
  }
  sermonBg(s: any): string { return s?.thumbnail_url ? this.imgBg(s.thumbnail_url) : this.cardBg(0); }

  /**
   * Menu / footer links. The app has <base href="/">, so a plain href="#about" would send the browser to
   * the home page instead of scrolling. We scroll to the section ourselves.
   */
  go(id: string, ev: Event): void {
    ev.preventDefault();
    this.menuOpen = false;
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  slide(el: HTMLElement, dir: number): void { el.scrollBy({ left: dir * Math.max(240, el.clientWidth * 0.8) }); }
  onScroll(el: HTMLElement, key: string): void {
    const max = el.scrollWidth - el.clientWidth;
    this.dots[key] = max > 0 ? Math.round((el.scrollLeft / max) * 3) : 0;
  }
  dot(key: string): number { return this.dots[key] ?? 0; }

  get color(): string { return this.c.color || '#4f46e5'; }
  initials(name: string): string {
    return String(name || '').replace(/^(rev\.?|pastor|elder|sis\.?|bro\.?|dr\.?|apostle|prophet)\s+/i, '')
      .split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  }
  mapUrl(): string { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(this.c.address || ''); }
  wa(): string { return 'https://wa.me/' + String(this.c.phone || '').replace(/\D/g, ''); }
}