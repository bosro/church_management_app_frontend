// src/app/features/voting/services/voting.service.ts
import { Injectable } from '@angular/core';
import { Observable, from, throwError } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { SupabaseService } from '../../../core/services/supabase';
import { AuthService } from '../../../core/services/auth';
import {
  VotingCategory, VotingNominee, VotingVote,
  VotingCategoryFormData, NomineeFormData
} from '../../../models/voting.model';

/** Roles that run the vote and therefore cannot take part in it. */
export const NON_VOTING_ROLES = ['super_admin', 'church_admin', 'pastor'];

export interface VotingOverview {
  totalVotes: number;
  uniqueVoters: number | null;      // null when the database does not let this role see every vote
  eligibleVoters: number | null;    // null when it cannot be counted
  votesByDay: { day: string; votes: number }[];
  /** Real count per nominee, taken from the votes themselves (empty when not visible). */
  votesByNominee: Record<string, number>;
}

@Injectable({ providedIn: 'root' })
export class VotingService {
  constructor(
    private supabase: SupabaseService,
    private authService: AuthService,
  ) {}

  private get churchId() { return this.authService.getChurchId(); }
 private get userId() { return this.authService.getUserId(); }

  // ── CATEGORIES ────────────────────────────────────────

  getCategories(): Observable<VotingCategory[]> {
    return from(
      this.supabase.client
        .from('voting_categories')
        .select('*')
        .eq('church_id', this.churchId)
        .order('voting_start_at', { ascending: false })
    ).pipe(
      map(({ data, error }) => {
        if (error) throw new Error(error.message);
        return (data || []).map(c => this.enrichCategory(c));
      }),
      catchError(err => throwError(() => err))
    );
  }

  getCategoryById(id: string): Observable<VotingCategory> {
    return from(
      this.supabase.client
        .from('voting_categories')
        .select('*')
        .eq('id', id)
        .eq('church_id', this.churchId)
        .single()
    ).pipe(
      map(({ data, error }) => {
        if (error) throw new Error(error.message);
        return this.enrichCategory(data);
      }),
      catchError(err => throwError(() => err))
    );
  }

  createCategory(formData: VotingCategoryFormData): Observable<VotingCategory> {
    return from(
      this.supabase.client
        .from('voting_categories')
        .insert({
          ...formData,
          church_id: this.churchId,
          created_by: this.userId,
          is_active: true,
        })
        .select()
        .single()
    ).pipe(
      map(({ data, error }) => {
        if (error) throw new Error(error.message);
        return this.enrichCategory(data);
      }),
      catchError(err => throwError(() => err))
    );
  }

  updateCategory(id: string, formData: Partial<VotingCategoryFormData>): Observable<VotingCategory> {
    return from(
      this.supabase.client
        .from('voting_categories')
        .update({ ...formData, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('church_id', this.churchId)
        .select()
        .single()
    ).pipe(
      map(({ data, error }) => {
        if (error) throw new Error(error.message);
        return this.enrichCategory(data);
      }),
      catchError(err => throwError(() => err))
    );
  }

  deleteCategory(id: string): Observable<void> {
    return from(
      this.supabase.client
        .from('voting_categories')
        .delete()
        .eq('id', id)
        .eq('church_id', this.churchId)
    ).pipe(
      map(({ error }) => { if (error) throw new Error(error.message); }),
      catchError(err => throwError(() => err))
    );
  }

  // ── NOMINEES ──────────────────────────────────────────

  getNominees(categoryId: string): Observable<VotingNominee[]> {
    return from(
      (async () => {
        const [nomineesRes, votesRes] = await Promise.all([
          this.supabase.client
            .from('voting_nominees')
            .select('*')
            .eq('category_id', categoryId)
            .eq('is_approved', true)
            .order('vote_count', { ascending: false }),
          this.supabase.client
            .from('voting_votes')
            .select('nominee_id')
            .eq('category_id', categoryId)
            .eq('voter_id', this.userId)
        ]);

        if (nomineesRes.error) throw new Error(nomineesRes.error.message);

        const votedIds = new Set((votesRes.data || []).map(v => v.nominee_id));

        return (nomineesRes.data || []).map(n => ({
          ...n,
          has_voted: votedIds.has(n.id)
        })) as VotingNominee[];
      })()
    ).pipe(catchError(err => throwError(() => err)));
  }

  getAllNominees(categoryId: string): Observable<VotingNominee[]> {
    // For admin — includes unapproved
    return from(
      this.supabase.client
        .from('voting_nominees')
        .select('*')
        .eq('category_id', categoryId)
        .order('created_at', { ascending: false })
    ).pipe(
      map(({ data, error }) => {
        if (error) throw new Error(error.message);
        return data as VotingNominee[];
      }),
      catchError(err => throwError(() => err))
    );
  }

  addNominee(categoryId: string, formData: NomineeFormData): Observable<VotingNominee> {
    return from(
      this.supabase.client
        .from('voting_nominees')
        .insert({
          ...formData,
          category_id: categoryId,
          church_id: this.churchId,
          nominated_by: this.userId,
          is_approved: false,
          vote_count: 0,
        })
        .select()
        .single()
    ).pipe(
      map(({ data, error }) => {
        if (error) throw new Error(error.message);
        return data as VotingNominee;
      }),
      catchError(err => throwError(() => err))
    );
  }

  approveNominee(nomineeId: string): Observable<void> {
    return from(
      this.supabase.client
        .from('voting_nominees')
        .update({ is_approved: true, updated_at: new Date().toISOString() })
        .eq('id', nomineeId)
    ).pipe(
      map(({ error }) => { if (error) throw new Error(error.message); }),
      catchError(err => throwError(() => err))
    );
  }

  deleteNominee(nomineeId: string): Observable<void> {
    return from(
      this.supabase.client
        .from('voting_nominees')
        .delete()
        .eq('id', nomineeId)
    ).pipe(
      map(({ error }) => { if (error) throw new Error(error.message); }),
      catchError(err => throwError(() => err))
    );
  }

  // ── VOTES ─────────────────────────────────────────────

  castVote(categoryId: string, nomineeId: string): Observable<void> {
    return from(
      (async () => {
        // Admins and pastors run the vote, so they may not take part in it
        if (NON_VOTING_ROLES.includes(this.authService.getCurrentUserRole())) {
          throw new Error('Administrators cannot vote. You can follow the results instead.');
        }

        // Check vote limit
        const { count } = await this.supabase.client
          .from('voting_votes')
          .select('id', { count: 'exact', head: true })
          .eq('category_id', categoryId)
          .eq('voter_id', this.userId);

        const { data: category } = await this.supabase.client
          .from('voting_categories')
          .select('max_votes_per_user')
          .eq('id', categoryId)
          .single();

        if ((count || 0) >= (category?.max_votes_per_user || 1)) {
          throw new Error(`You have used all your votes for this category`);
        }

        const { error } = await this.supabase.client
          .from('voting_votes')
          .insert({
            category_id: categoryId,
            nominee_id: nomineeId,
            voter_id: this.userId,
            church_id: this.churchId,
          });

        if (error) {
          if (error.code === '23505') throw new Error('You already voted for this nominee');
          throw new Error(error.message);
        }
      })()
    ).pipe(catchError(err => throwError(() => err)));
  }

  removeVote(categoryId: string, nomineeId: string): Observable<void> {
    return from(
      this.supabase.client
        .from('voting_votes')
        .delete()
        .eq('category_id', categoryId)
        .eq('nominee_id', nomineeId)
        .eq('voter_id', this.userId)
    ).pipe(
      map(({ error }) => { if (error) throw new Error(error.message); }),
      catchError(err => throwError(() => err))
    );
  }

  getUserVoteCount(categoryId: string): Observable<number> {
    return from(
      this.supabase.client
        .from('voting_votes')
        .select('id', { count: 'exact', head: true })
        .eq('category_id', categoryId)
        .eq('voter_id', this.userId)
    ).pipe(
      map(({ count, error }) => {
        if (error) throw new Error(error.message);
        return count || 0;
      }),
      catchError(err => throwError(() => err))
    );
  }

  /**
   * Admin tracking: total votes, how many different people voted, how many people
   * could vote, and votes per day. Never throws: missing pieces come back as null.
   */
  getVotingOverview(categoryId: string, nomineeVoteSum: number): Observable<VotingOverview> {
    return from(
      (async (): Promise<VotingOverview> => {
        const overview: VotingOverview = {
          totalVotes: nomineeVoteSum, uniqueVoters: null, eligibleVoters: null, votesByDay: [], votesByNominee: {},
        };

        const votesRes = await this.supabase.client
          .from('voting_votes')
          .select('voter_id, nominee_id, created_at')
          .eq('category_id', categoryId)
          .limit(50000);

        // If the database only returns our own rows (none, for an admin) the list is
        // incomplete, so we keep the nominee totals and skip the per-person numbers.
        const rows = votesRes.data || [];
        if (!votesRes.error && rows.length > 0 && rows.length >= nomineeVoteSum) {
          overview.totalVotes = rows.length;
          overview.uniqueVoters = new Set(rows.map(r => r.voter_id)).size;
          for (const r of rows) {
            overview.votesByNominee[r.nominee_id] = (overview.votesByNominee[r.nominee_id] || 0) + 1;
          }
          const byDay = new Map<string, number>();
          for (const r of rows) {
            const d = (r.created_at || '').slice(0, 10);
            if (d) byDay.set(d, (byDay.get(d) || 0) + 1);
          }
          overview.votesByDay = [...byDay.entries()]
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([day, votes]) => ({ day, votes }));
        } else if (!votesRes.error && rows.length === 0 && nomineeVoteSum === 0) {
          overview.uniqueVoters = 0;
        }

        const eligibleRes = await this.supabase.client
          .from('profiles')
          .select('id', { count: 'exact', head: true })
          .eq('church_id', this.churchId)
          .not('role', 'in', `(${NON_VOTING_ROLES.join(',')})`);
        if (!eligibleRes.error && eligibleRes.count != null) overview.eligibleVoters = eligibleRes.count;

        return overview;
      })()
    ).pipe(catchError(err => throwError(() => err)));
  }

  // ── EXPORT ────────────────────────────────────────────

  /**
   * Final standings for every category, ranked, ready for a spreadsheet.
   * Real vote counts (from the votes themselves) win over the stored counter when visible,
   * the same rule the results page uses.
   */
  async getStandingsForExport(): Promise<{
    category: string; status: string; rank: number; nominee: string; votes: number; result: string;
  }[]> {
    const catsRes = await this.supabase.client
      .from('voting_categories')
      .select('*')
      .eq('church_id', this.churchId)
      .order('voting_start_at', { ascending: true });
    if (catsRes.error) throw new Error(catsRes.error.message);
    const cats = (catsRes.data || []).map(c => this.enrichCategory(c));

    const out: { category: string; status: string; rank: number; nominee: string; votes: number; result: string }[] = [];
    const statusText: Record<string, string> = {
      upcoming: 'Upcoming', nominations_open: 'Nominations open', voting_open: 'Voting open', closed: 'Closed',
    };

    for (const cat of cats) {
      const nomRes = await this.supabase.client
        .from('voting_nominees').select('*')
        .eq('category_id', cat.id).eq('is_approved', true);
      if (nomRes.error) throw new Error(nomRes.error.message);
      const nominees = nomRes.data || [];
      if (!nominees.length) continue;

      const sum = nominees.reduce((a: number, n: any) => a + (n.vote_count || 0), 0);
      const overview = await new Promise<VotingOverview | null>((resolve) =>
        this.getVotingOverview(cat.id, sum).subscribe({ next: resolve, error: () => resolve(null) }));

      const rows = nominees
        .map((n: any) => ({
          name: n.nominee_name as string,
          votes: Math.max(n.vote_count || 0, overview?.votesByNominee?.[n.id] || 0),
        }))
        .sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name));

      const top = rows[0].votes;
      const tiedAtTop = rows.filter(r => r.votes === top).length > 1;
      const closed = cat.status === 'closed';

      let rank = 0, prev = -1;
      rows.forEach((r, i) => {
        if (r.votes !== prev) { rank = i + 1; prev = r.votes; }
        let result = '';
        if (r.votes > 0 && rank === 1) {
          result = closed ? (tiedAtTop ? 'Winner (tie)' : 'Winner') : 'Leading (voting not closed)';
        }
        out.push({
          category: cat.title, status: statusText[cat.status || 'upcoming'] || '',
          rank, nominee: r.name, votes: r.votes, result,
        });
      });
    }
    return out;
  }

  // ── HELPERS ───────────────────────────────────────────

  private enrichCategory(c: any): VotingCategory {
    const now = new Date();
    const start = new Date(c.voting_start_at);
    const end = new Date(c.voting_end_at);
    const nomStart = c.nominations_start_at ? new Date(c.nominations_start_at) : null;
    const nomEnd = c.nominations_end_at ? new Date(c.nominations_end_at) : null;

    let status: VotingCategory['status'] = 'upcoming';
    if (now > end) status = 'closed';
    else if (now >= start && now <= end) status = 'voting_open';
    else if (nomStart && nomEnd && now >= nomStart && now <= nomEnd) status = 'nominations_open';

    return { ...c, status };
  }
}