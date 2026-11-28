// src/app/core/services/visitor-tracker.service.ts
// Records visits to the PUBLIC pages of the app (landing, /auth/signin, /auth/signup, /sample-church) so the
// super admin can see who looked but did not sign up. It never records anything under /main (signed-in screens),
// and stores no IP address or name. When someone signs in, their earlier visits are attached to their church.
//
// Use: in your root component (the one with <router-outlet>):  constructor(private tracker: VisitorTrackerService) {}
//      ngOnInit() { this.tracker.start(); }
import { Injectable } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import { SupabaseService } from './supabase';
import { AuthService } from './auth';

const PUBLIC_PREFIXES = ['/auth', '/sample-church'];
const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|whatsapp|telegram/i;

@Injectable({ providedIn: 'root' })
export class VisitorTrackerService {
    private started = false;
    private linked = false;
    private vid = '';
    private sid = '';
    private ref = '';
    private lastPath = '';

    constructor(private router: Router, private supabase: SupabaseService, private auth: AuthService) { }

    start(): void {
        if (this.started || typeof window === 'undefined') return;
        this.started = true;
        try { if ((navigator as any).doNotTrack === '1') return; } catch { /* ignore */ }
        if (BOT.test(navigator.userAgent || '')) return;

        const q = new URLSearchParams(window.location.search);
        // visitor id: adopt the one the website passed along (?vid=), else our own
        const fromUrl = (q.get('vid') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
        this.vid = fromUrl.length >= 8 ? fromUrl : (this.read('cm_vid') || '');
        if (!this.vid) this.vid = 'v' + this.rnd();
        this.write('cm_vid', this.vid);
        this.sid = this.readSession('cm_sid') || ('s' + this.rnd());
        this.writeSession('cm_sid', this.sid);

        const r = (q.get('ref') || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40);
        if (r) this.write('cm_ref', r + '|' + Date.now());
        const saved = this.read('cm_ref');
        if (r) this.ref = r;
        else if (saved) { const p = saved.split('|'); if (p[1] && Date.now() - Number(p[1]) < 30 * 864e5) this.ref = p[0]; }

        this.router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd)).subscribe((e) => this.onNav(e.urlAfterRedirects || e.url));

        // when someone signs in, attach this browser's earlier visits to their account
        (this.auth as any).currentProfile$?.subscribe((profile: any) => {
            if (profile?.id && !this.linked) {
                this.linked = true;
                this.supabase.client.rpc('link_visitor', { p_visitor_id: this.vid }).then(() => { }, () => { });
            }
        });
    }

    private onNav(url: string): void {
        const path = (url || '/').split('?')[0].split('#')[0] || '/';
        if (path.startsWith('/main')) return;
        const isPublic = path === '/' || PUBLIC_PREFIXES.some((p) => path === p || path.startsWith(p + '/'));
        if (!isPublic || path === this.lastPath) return;
        this.lastPath = path;
        this.send('view', path);
    }

    /** Optional: call from the sign-up button handler if you want to count attempts. */
    trackSignupClick(): void { this.send('click_signup', this.lastPath || '/auth/signup'); }

    private send(ev: string, path: string): void {
        const w = window.innerWidth || 0;
        const ua = navigator.userAgent || '';
        const data = {
            vid: this.vid, sid: this.sid, ev, site: 'app', ref: this.ref, path, title: document.title,
            referrer: document.referrer && document.referrer.indexOf(window.location.host) === -1 ? document.referrer : '',
            device: w < 700 ? 'mobile' : w < 1100 ? 'tablet' : 'desktop',
            browser: /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /SamsungBrowser/.test(ua) ? 'Samsung' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Other',
            os: /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Other',
            screen_w: w, lang: (navigator.language || '').slice(0, 12), ua: ua.slice(0, 200),
        };
        try { this.supabase.client.rpc('track_event', { p_data: data }).then(() => { }, () => { }); } catch { /* never break the app */ }
    }

    private rnd(): string {
        const a = new Uint8Array(12);
        try { crypto.getRandomValues(a); } catch { for (let i = 0; i < 12; i++) a[i] = Math.floor(Math.random() * 256); }
        return Array.from(a, (b) => ('0' + b.toString(16)).slice(-2)).join('');
    }
    private read(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } }
    private write(k: string, v: string): void { try { localStorage.setItem(k, v); } catch { /* ignore */ } }
    private readSession(k: string): string | null { try { return sessionStorage.getItem(k); } catch { return null; } }
    private writeSession(k: string, v: string): void { try { sessionStorage.setItem(k, v); } catch { /* ignore */ } }
}
