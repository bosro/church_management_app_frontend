// src/app/features/voting/components/voting-detail/voting-detail.ts
import { Component, OnInit, OnDestroy } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { Subject, interval } from 'rxjs';
import { takeUntil, debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { VotingService, VotingOverview } from '../../services/voting.service';
import { VotingCategory, VotingNominee } from '../../../../models/voting.model';
import { PermissionService } from '../../../../core/services/permission.service';
import { MemberService } from '../../../members/services/member.service';
import { Member } from '../../../../models/member.model';

@Component({
  selector: 'app-voting-detail',
  standalone: false,
  templateUrl: './voting-detail.html',
  styleUrl: './voting-detail.scss',
})
export class VotingDetail implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  private searchSubject = new Subject<string>();

  categoryId = '';
  category: VotingCategory | null = null;
  nominees: VotingNominee[] = [];
  allNominees: VotingNominee[] = [];

  loading = false;
  loadingNominees = false;
  voting: Record<string, boolean> = {};
  errorMessage = '';
  successMessage = '';

  userVoteCount = 0;
  canManage = false;
  /** Admins/pastors run the vote, so they only observe it. */
  canVote = true;
  activeTab: 'vote' | 'manage' | 'results' = 'vote';

  // ── Admin tracking ─────────────────────────────────
  overview: VotingOverview | null = null;
  loadingOverview = false;
  lastRefreshed: Date | null = null;

  // ── Nominate Modal ─────────────────────────────────
  showNominateModal = false;
  memberSearchTerm = '';
  memberSearchResults: Member[] = [];
  searchingMembers = false;
  selectedMember: Member | null = null;
  nominationNote = '';
  submittingNomination = false;

  // ── Delete Nominee Confirm Modal ───────────────────
  showDeleteNomineeModal = false;
  nomineeToDelete: VotingNominee | null = null;
  deletingNominee = false;

  constructor(
    private votingService: VotingService,
    private membersService: MemberService,
    private router: Router,
    private route: ActivatedRoute,
    public permissionService: PermissionService,
  ) {}

  ngOnInit(): void {
    this.canManage =
      this.permissionService.isAdmin ||
      this.permissionService.hasRole(['church_admin', 'pastor']) ||
      this.permissionService.voting.manage;
    // canManage = super_admin, church_admin, pastor: the people who run the vote
    this.canVote = !this.canManage;
    this.categoryId = this.route.snapshot.paramMap.get('id') || '';
    if (this.categoryId) {
      this.loadCategory();
      this.loadNominees();
      if (this.canManage) {
        this.activeTab = 'results';
        this.loadAllNominees();
        // keep the numbers fresh while people are voting
        interval(30000)
          .pipe(takeUntil(this.destroy$))
          .subscribe(() => { if (this.isVotingOpen && !document.hidden) this.refreshResults(); });
      }
    }

    // Debounced member search
    this.searchSubject
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(term => this.searchMembers(term));
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ── Data Loading ───────────────────────────────────

  private loadCategory(): void {
    this.loading = true;
    this.votingService.getCategoryById(this.categoryId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (cat) => { this.category = cat; this.loading = false; },
        error: (err) => { this.errorMessage = err.message; this.loading = false; },
      });
  }

  private loadNominees(): void {
    this.loadingNominees = true;
    this.votingService.getNominees(this.categoryId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (nominees) => {
          this.nominees = nominees;
          this.userVoteCount = nominees.filter(n => n.has_voted).length;
          this.loadingNominees = false;
        },
        error: (err) => { this.errorMessage = err.message; this.loadingNominees = false; },
      });
  }

  private loadAllNominees(): void {
    this.votingService.getAllNominees(this.categoryId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (nominees) => { this.allNominees = nominees; this.loadOverview(); },
        error: () => {},
      });
  }

  private loadOverview(): void {
    if (!this.canManage) return;
    this.loadingOverview = true;
    this.votingService.getVotingOverview(this.categoryId, this.allVoteSum)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (o) => { this.overview = o; this.loadingOverview = false; this.lastRefreshed = new Date(); },
        error: () => { this.loadingOverview = false; },
      });
  }

  refreshResults(): void {
    this.loadNominees();
    this.loadAllNominees();
  }

  // ── Nominate Modal: Member Search ──────────────────

  openNominateModal(): void {
    this.showNominateModal = true;
    this.memberSearchTerm = '';
    this.memberSearchResults = [];
    this.selectedMember = null;
    this.nominationNote = '';
  }

  closeNominateModal(): void {
    this.showNominateModal = false;
    this.memberSearchTerm = '';
    this.memberSearchResults = [];
    this.selectedMember = null;
    this.nominationNote = '';
  }

  onMemberSearch(term: string): void {
    this.selectedMember = null;
    if (term.trim().length < 2) {
      this.memberSearchResults = [];
      return;
    }
    this.searchSubject.next(term.trim());
  }

  private searchMembers(term: string): void {
    this.searchingMembers = true;
   this.membersService.getMembers({ search_term: term }, 1, 20)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: ({ data }) => {
          // Filter out already-nominated members
          const nominatedMemberIds = new Set(
            this.allNominees.map(n => n.member_id).filter(Boolean)
          );
          this.memberSearchResults = data.filter(m => !nominatedMemberIds.has(m.id));
          this.searchingMembers = false;
        },
        error: () => { this.searchingMembers = false; },
      });
  }

  selectMember(member: Member): void {
    this.selectedMember = member;
    this.memberSearchTerm = this.getMemberFullName(member);
    this.memberSearchResults = [];
  }

  clearSelectedMember(): void {
    this.selectedMember = null;
    this.memberSearchTerm = '';
    this.memberSearchResults = [];
  }

  getMemberFullName(member: Member): string {
    return [member.first_name, member.middle_name, member.last_name]
      .filter(Boolean).join(' ');
  }

  submitNomination(): void {
    if (!this.selectedMember) return;
    this.submittingNomination = true;

    const formData = {
      nominee_name: this.getMemberFullName(this.selectedMember),
      nominee_description: this.nominationNote.trim() || undefined,
      nominee_photo_url: this.selectedMember.photo_url || undefined,
      member_id: this.selectedMember.id,
    };

    this.votingService.addNominee(this.categoryId, formData)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.successMessage = `${formData.nominee_name} has been nominated! An admin will review before they appear on the ballot.`;
          this.closeNominateModal();
          this.submittingNomination = false;
          if (this.canManage) this.loadAllNominees();
          setTimeout(() => (this.successMessage = ''), 6000);
        },
        error: (err) => {
          this.errorMessage = err.message || 'Failed to submit nomination';
          this.submittingNomination = false;
        },
      });
  }

  // ── Voting ─────────────────────────────────────────

  castVote(nominee: VotingNominee): void {
    if (!this.isVotingOpen || !this.canVote) return;
    if (nominee.has_voted) { this.removeVote(nominee); return; }

    if (this.userVoteCount >= this.maxVotes) {
      this.errorMessage = `You have used all ${this.maxVotes} vote(s) for this category.`;
      setTimeout(() => (this.errorMessage = ''), 4000);
      return;
    }

    this.voting[nominee.id] = true;
    this.votingService.castVote(this.categoryId, nominee.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          nominee.has_voted = true;
          nominee.vote_count++;
          this.userVoteCount++;
          this.voting[nominee.id] = false;
          this.successMessage = `Voted for ${nominee.nominee_name}!`;
          setTimeout(() => (this.successMessage = ''), 3000);
        },
        error: (err) => {
          this.errorMessage = err.message;
          this.voting[nominee.id] = false;
        },
      });
  }

  removeVote(nominee: VotingNominee): void {
    this.voting[nominee.id] = true;
    this.votingService.removeVote(this.categoryId, nominee.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          nominee.has_voted = false;
          nominee.vote_count = Math.max(0, nominee.vote_count - 1);
          this.userVoteCount = Math.max(0, this.userVoteCount - 1);
          this.voting[nominee.id] = false;
        },
        error: (err) => {
          this.errorMessage = err.message;
          this.voting[nominee.id] = false;
        },
      });
  }

  // ── Admin Actions ──────────────────────────────────

  approveNominee(nominee: VotingNominee): void {
    this.votingService.approveNominee(nominee.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          nominee.is_approved = true;
          this.loadNominees();
          this.successMessage = `${nominee.nominee_name} approved — now visible on the ballot!`;
          setTimeout(() => (this.successMessage = ''), 4000);
        },
        error: (err) => { this.errorMessage = err.message; },
      });
  }

  openDeleteNomineeModal(nominee: VotingNominee): void {
    this.nomineeToDelete = nominee;
    this.showDeleteNomineeModal = true;
  }

  closeDeleteNomineeModal(): void {
    this.nomineeToDelete = null;
    this.showDeleteNomineeModal = false;
  }

  confirmDeleteNominee(): void {
    if (!this.nomineeToDelete) return;
    this.deletingNominee = true;

    this.votingService.deleteNominee(this.nomineeToDelete.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => {
          this.successMessage = `${this.nomineeToDelete!.nominee_name} removed from nominees.`;
          this.deletingNominee = false;
          this.closeDeleteNomineeModal();
          this.loadNominees();
          this.loadAllNominees();
          setTimeout(() => (this.successMessage = ''), 3000);
        },
        error: (err) => {
          this.errorMessage = err.message;
          this.deletingNominee = false;
        },
      });
  }

  // ── Admin tracking getters ─────────────────────────

  /** Sum of every nominee's vote_count (approved nominees only can hold votes). */
  get allVoteSum(): number { return this.allNominees.reduce((s, n) => s + (n.vote_count || 0), 0); }
  get totalVotesCast(): number {
    return Math.max(this.overview?.totalVotes ?? 0, this.allVoteSum);
  }
  get approvedCount(): number { return this.allNominees.filter(n => n.is_approved).length; }
  get pendingCount(): number { return this.allNominees.filter(n => !n.is_approved).length; }

  /**
   * Votes for one nominee. Uses the nominee's stored counter, but if the real votes
   * are visible to this admin and show more, those win (the stored counter can lag
   * behind when the database trigger that maintains it is missing).
   */
  votesFor(n: VotingNominee): number {
    return Math.max(n.vote_count || 0, this.overview?.votesByNominee?.[n.id] || 0);
  }

  get rankedNominees(): VotingNominee[] {
    return this.allNominees
      .filter(n => n.is_approved)
      .sort((a, b) => this.votesFor(b) - this.votesFor(a) || a.nominee_name.localeCompare(b.nominee_name));
  }
  get leaderVotes(): number { return this.rankedNominees[0] ? this.votesFor(this.rankedNominees[0]) : 0; }
  /** True when two or more nominees share the top spot with at least one vote. */
  get isTie(): boolean {
    const r = this.rankedNominees;
    return r.length > 1 && this.votesFor(r[0]) > 0 && this.votesFor(r[0]) === this.votesFor(r[1]);
  }
  getAdminPercent(n: VotingNominee): number {
    const total = this.totalVotesCast;
    return total ? Math.round((this.votesFor(n) / total) * 100) : 0;
  }

  /** Share of eligible people who have voted at least once. */
  get participationPct(): number | null {
    const o = this.overview;
    if (!o || o.uniqueVoters == null || !o.eligibleVoters) return null;
    return Math.min(100, Math.round((o.uniqueVoters / o.eligibleVoters) * 100));
  }

  /** How far through the voting window we are (0–100). */
  get timeProgress(): number {
    if (!this.category) return 0;
    const s = new Date(this.category.voting_start_at).getTime();
    const e = new Date(this.category.voting_end_at).getTime();
    const now = Date.now();
    if (now <= s) return 0;
    if (now >= e) return 100;
    return Math.round(((now - s) / (e - s)) * 100);
  }
  get timeLeftLabel(): string {
    if (!this.category) return '';
    const s = new Date(this.category.voting_start_at).getTime();
    const e = new Date(this.category.voting_end_at).getTime();
    const now = Date.now();
    const fmt = (ms: number) => {
      const mins = Math.max(1, Math.round(ms / 60000));
      if (mins < 60) return `${mins} minute${mins !== 1 ? 's' : ''}`;
      const hrs = Math.round(mins / 60);
      if (hrs < 48) return `${hrs} hour${hrs !== 1 ? 's' : ''}`;
      const days = Math.round(hrs / 24);
      return `${days} day${days !== 1 ? 's' : ''}`;
    };
    if (now < s) return `Opens in ${fmt(s - now)}`;
    if (now > e) return 'Voting has ended';
    return `${fmt(e - now)} left`;
  }

  get maxDayVotes(): number {
    return Math.max(1, ...(this.overview?.votesByDay.map(d => d.votes) ?? [1]));
  }
  formatDay(day: string): string {
    return new Date(day + 'T00:00:00').toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
  }

  // ── Computed getters ───────────────────────────────

  get isVotingOpen(): boolean { return this.category?.status === 'voting_open'; }
  get isNominationsOpen(): boolean {
    return this.category?.status === 'nominations_open' || this.category?.status === 'voting_open';
  }
  get maxVotes(): number { return this.category?.max_votes_per_user || 1; }
  get votesRemaining(): number { return Math.max(0, this.maxVotes - this.userVoteCount); }
  get totalVotes(): number { return this.nominees.reduce((sum, n) => sum + n.vote_count, 0); }

  getVotePercent(nominee: VotingNominee): number {
    if (this.totalVotes === 0) return 0;
    return Math.round((nominee.vote_count / this.totalVotes) * 100);
  }

  getStatusLabel(status: VotingCategory['status']): string {
    const map: Record<string, string> = {
      upcoming: 'Upcoming', nominations_open: 'Nominations Open',
      voting_open: 'Voting Open', closed: 'Closed',
    };
    return map[status || 'upcoming'] || '';
  }

  formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('en-GH', {
      day: 'numeric', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  }

  goBack(): void { this.router.navigate(['/main/voting']); }
}
