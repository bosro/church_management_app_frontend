// src/app/core/services/auth.service.ts
// KEY CHANGE: initializeAuth() now always awaits loadCurrentUserPermissions()
// before setting authReady = true. This ensures permissions are in memory
// before any guard evaluates them on a hard refresh or post-invite login.
import { Injectable, Injector } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, from, of, throwError } from 'rxjs';
import { map, catchError, tap, switchMap, filter, take } from 'rxjs/operators';
import {
  User,
  AuthResponse,
  SignUpData,
  SignupRequest,
  UserRole,
} from '../../models/user.model';
import { SupabaseService } from './supabase';
import { SubscriptionService } from './subscription.service';
import { UserRolesService } from '../../features/user-roles/services/user-roles';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private currentProfileSubject = new BehaviorSubject<User | null>(null);
  public currentProfile$ = this.currentProfileSubject.asObservable();

  private loadingSubject = new BehaviorSubject<boolean>(false);
  public loading$ = this.loadingSubject.asObservable();

  private authReadySubject = new BehaviorSubject<boolean>(false);
  public authReady$ = this.authReadySubject.asObservable();

  private userRolesService?: any;

  private churchFeaturesSubject = new BehaviorSubject<string[]>([]);
  churchFeatures$ = this.churchFeaturesSubject.asObservable();

  private subscriptionService?: any;

  constructor(
    private supabase: SupabaseService,
    private router: Router,
    private injector: Injector,
  ) {
    this.initializeAuth();
  }

  setSubscriptionService(service: any): void {
    this.subscriptionService = service;
  }

  setUserRolesService(service: any): void {
    this.userRolesService = service;
  }

  private getUserRolesService(): UserRolesService {
    return this.injector.get(UserRolesService);
  }

  private initializeAuth() {
    this.supabase.authInitialized$
      .pipe(
        filter((initialized) => initialized),
        take(1),
        switchMap(() => this.supabase.currentUser$),
      )
      .subscribe(async (user) => {
        if (user) {
          // Already signed in, but the church was deactivated meanwhile
          if (!(await this.isMyChurchActive())) {
            const info = await this.getPausedInfo(); // must be read BEFORE signing out
            await this.supabase.client.auth.signOut();
            this.currentProfileSubject.next(null);
            this.getUserRolesService().clearCurrentUserPermissions();
            this.authReadySubject.next(true);
            try { sessionStorage.setItem('churchman_paused', JSON.stringify(info || {})); } catch { /* ignore */ }
            this.router.navigate(['/account-paused']);
            return;
          }
          await this.loadUserProfile(user.id);
          await this.loadChurchFeatures();

          // Always load permissions on boot/refresh — guards depend on this
          await this.getUserRolesService().loadCurrentUserPermissions();

          if (this.subscriptionService) {
            this.subscriptionService.loadStatus();
          }
        } else {
          this.currentProfileSubject.next(null);
          // No user — mark permissions as "loaded" (empty set) so guards don't hang
          this.getUserRolesService().clearCurrentUserPermissions();
        }
        // Only set authReady AFTER permissions are in memory
        this.authReadySubject.next(true);
      });
  }

  /**
   * False ONLY when the logged-in person belongs to a deactivated church.
   * If the check itself cannot run (e.g. database function not installed
   * yet) we do NOT lock anyone out.
   */
  private async isMyChurchActive(): Promise<boolean> {
    try {
      const { data, error } = await this.supabase.client.rpc('my_church_is_active');
      if (error) return true;
      return data !== false;
    } catch {
      return true;
    }
  }

  /** Why the church is paused (null if the database function isn't installed yet). */
  private async getPausedInfo(): Promise<{ church_name?: string; reason?: string | null; suspended?: boolean } | null> {
    try {
      const { data, error } = await this.supabase.client.rpc('get_my_church_access');
      if (error || !data) return null;
      return data as any;
    } catch {
      return null;
    }
  }

  private pausedMessage(info: { church_name?: string; reason?: string | null; suspended?: boolean } | null): string {
    if (info?.suspended && info.reason) {
      return `This church account is paused. Reason: ${info.reason}. Please contact support.`;
    }
    return 'This church account has been deactivated. Please contact support.';
  }

  private async loadUserProfile(userId: string) {
    try {
      const { data, error } = await this.supabase.query<User>('profiles', {
        filters: { id: userId },
        select: '*',
      });

      if (error) {
        console.error('Error loading user profile:', error);
        return;
      }

      if (data && data.length > 0) {
        this.currentProfileSubject.next(data[0]);
      }
    } catch (error) {
      console.error('Failed to load user profile:', error);
    }
  }

  get currentProfile(): User | null {
    return this.currentProfileSubject.value;
  }

  get isAuthenticated(): boolean {
    return !!this.supabase.currentUser;
  }

  getCurrentUserRole(): string {
    return this.currentProfile?.role || '';
  }

  signIn(email: string, password: string): Observable<AuthResponse> {
    this.loadingSubject.next(true);

    return from(
      this.supabase.client.auth.signInWithPassword({ email, password }),
    ).pipe(
      switchMap(async ({ data, error }) => {
        if (error) throw error;

        // A deactivated church cannot sign in (checked before anything else)
        if (!(await this.isMyChurchActive())) {
          const info = await this.getPausedInfo(); // must be read BEFORE signing out
          await this.supabase.client.auth.signOut();
          throw new Error(this.pausedMessage(info));
        }

        const { data: profile } = await this.supabase.query<User>('profiles', {
          filters: { id: data.user!.id },
          select: '*',
        });

        if (!profile || profile.length === 0) {
          throw new Error('Profile not found');
        }

        let userProfile = profile[0];

        // Supabase says the email is confirmed but the profile was never updated: repair it now.
        if ((userProfile.approval_status || 'pending') === 'pending' && data.user?.email_confirmed_at) {
          const { data: synced, error: syncError } =
            await this.supabase.client.rpc('sync_my_confirmation');
          if (syncError || synced !== true) {
            console.error('sync_my_confirmation failed:', syncError);
            await this.supabase.client.auth.signOut();
            throw new Error(
              'Your email is confirmed, but we could not finish activating your account. Please try again or contact support.',
            );
          }
          const { data: fresh } = await this.supabase.query<User>('profiles', {
            filters: { id: data.user.id },
            select: '*',
          });
          userProfile = fresh?.[0] ?? userProfile;
        }

        const approvalStatus = userProfile.approval_status || 'pending';

        if (approvalStatus === 'pending') {
          await this.supabase.client.auth.signOut();
          throw new Error(
            'Please confirm your email address first. ' +
              'Check your inbox for a confirmation link. ' +
              'Once confirmed you can sign in immediately.',
          );
        }

        if (approvalStatus === 'rejected') {
          await this.supabase.client.auth.signOut();
          throw new Error(
            'Your signup request was not approved. Please contact support for more information.',
          );
        }

        if (!userProfile.is_active) {
          await this.supabase.client.auth.signOut();
          throw new Error('Your account is inactive. Please contact support.');
        }

        const adminRoles: UserRole[] = ['super_admin', 'church_admin'];
        const isAdmin = adminRoles.includes(userProfile.role);

        if (!isAdmin && !data.user?.email_confirmed_at) {
          await this.supabase.client.auth.signOut();
          throw new Error(
            'Please verify your email address before signing in. Check your inbox for the confirmation link.',
          );
        }

        // Set profile before loading permissions
        this.currentProfileSubject.next(userProfile);

        await this.loadChurchFeatures();

        // Load permissions and wait for them to fully resolve
        await this.getUserRolesService().loadCurrentUserPermissions();

        // Only mark auth as ready once permissions are in memory
        this.authReadySubject.next(true);

        if (this.subscriptionService) {
          this.subscriptionService.loadStatus();
        }

        return {
          user: userProfile,
          session: data.session,
        };
      }),
      tap(() => this.loadingSubject.next(false)),
      catchError((error) => {
        this.loadingSubject.next(false);
        console.error('Sign in error:', error);
        return throwError(
          () => new Error(error.message || 'Failed to sign in'),
        );
      }),
    );
  }

  private async loadChurchFeatures(): Promise<void> {
    const churchId = this.getChurchId();
    if (!churchId) return;

    const { data, error } = await this.supabase.client
      .from('churches')
      .select('enabled_features')
      .eq('id', churchId)
      .single();

    if (!error && data) {
      this.churchFeaturesSubject.next(data.enabled_features || []);
    }
  }

  hasChurchFeature(feature: string): boolean {
    return this.churchFeaturesSubject.value.includes(feature);
  }

  private async handleMemberSignup(
    data: any,
    signUpData: SignUpData,
  ): Promise<any> {
    const result = await this.supabase.callFunction('create_member_signup', {
      p_user_id: data.user.id,
      p_full_name: signUpData.full_name,
      p_email: signUpData.email,
      p_phone: signUpData.phone,
      p_church_id: signUpData.church_id,
    });

    if (result.error) {
      console.error('create_member_signup error:', result.error);
    }

    return {
      ...data,
      needsEmailConfirmation: !data.user.email_confirmed_at,
      pendingApproval: false,
      message:
        'Account created! Please check your email and click the confirmation link to activate your account. You can sign in immediately after confirming.',
    };
  }

  getBranchId(): string | undefined {
    return this.currentProfile?.branch_id ?? undefined;
  }

  /**
   * True when this user's data should be limited to their own branch.
   *  • A pastor with a branch is ALWAYS branch-scoped (existing behaviour, unchanged).
   *  • When the church has the 'branch_autonomy' feature switched on, other staff
   *    roles that have a branch (e.g. a branch church_admin / finance_officer) are
   *    scoped too. super_admin and people with no branch are never scoped.
   */
  isBranchPastor(): boolean {
    const role = this.getCurrentUserRole();
    if (!this.currentProfile?.branch_id) return false;
    if (role === 'pastor') return true;
    return (
      this.hasChurchFeature('branch_autonomy') &&
      ['church_admin', 'finance_officer', 'senior_pastor', 'associate_pastor'].includes(role as string)
    );
  }

  /** Readable alias used by new code */
  isBranchScoped(): boolean {
    return this.isBranchPastor();
  }

  isChurchAdmin(): boolean {
    const role = this.getCurrentUserRole();
    return role === 'church_admin' || role === 'super_admin';
  }

  private async handleAdminSignup(
    data: any,
    signUpData: SignUpData,
  ): Promise<any> {
    // Create church + signup_request + link profile in one atomic DB call
    const { data: result, error } = await this.supabase.client.rpc(
      'create_admin_signup',
      {
        p_user_id: data.user.id,
        p_full_name: signUpData.full_name,
        p_email: signUpData.email,
        p_phone: signUpData.phone,
        p_position: signUpData.position,
        p_church_name: signUpData.church_name,
        p_church_location: signUpData.church_location,
        p_church_size: signUpData.church_size,
        p_how_heard: signUpData.how_heard || null,
      },
    );

    if (error) {
      console.error('create_admin_signup error:', error);
    }

    if (result?.success === false) {
      console.warn('create_admin_signup warning:', result.message);
    }

    try {
      await this.supabase.invokeEdgeFunction('notify-admin-signup', {
        full_name: signUpData.full_name,
        email: signUpData.email,
        phone: signUpData.phone,
        church_name: signUpData.church_name,
        church_location: signUpData.church_location,
        position: signUpData.position,
        church_size: signUpData.church_size,
        how_heard: signUpData.how_heard,
        suggested_role: result?.role || 'church_admin',
        request_id: result?.church_id,
      });
    } catch (notifyError) {
      console.warn('Failed to send admin notification:', notifyError);
    }

    return {
      ...data,
      needsEmailConfirmation: !data.user.email_confirmed_at,
      pendingApproval: false,
      message:
        error || result?.success === false
          ? 'Your account was created, but we could not finish setting up your church. Please confirm your email, then contact support.'
          : 'Please check your email to confirm your account. Once confirmed, you can sign in immediately!',
    };
  }

  signUp(signUpData: SignUpData): Observable<any> {
    this.loadingSubject.next(true);

    // ✅ Compute the role upfront based on signup type
    // The handle_new_user() trigger reads this from raw_user_meta_data
    // and writes it to profiles.role immediately on auth.users INSERT
    const role: UserRole =
      signUpData.signup_type === 'member'
        ? 'member'
        : this.mapPositionToRole(signUpData.position || '');

    // ✅ Build metadata that the trigger will consume
    const userMetadata: Record<string, any> = {
      full_name: signUpData.full_name,
      role: role,
      phone_number: signUpData.phone,
    };

    // Keep the church details on the auth user, so a half-finished sign-up can be repaired later
    if (signUpData.signup_type === 'admin') {
      userMetadata['church_name'] = signUpData.church_name;
      userMetadata['church_location'] = signUpData.church_location;
      userMetadata['church_size'] = signUpData.church_size;
      userMetadata['position'] = signUpData.position;
    }

    // Only members carry a church_id at signup time
    if (signUpData.signup_type === 'member' && signUpData.church_id) {
      userMetadata['church_id'] = signUpData.church_id;
    }

    return from(
      this.supabase.client.auth.signUp({
        email: signUpData.email,
        password: signUpData.password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/email-confirmed`,
          data: userMetadata,
        },
      }),
    ).pipe(
      switchMap(async ({ data, error }) => {
        if (error) {
          console.error('Auth signup error:', error);
          throw error;
        }

        if (!data.user) {
          throw new Error('User creation failed');
        }

        // ⛔ DUPLICATE GUARD
        // When the email is already registered (confirmed or not), Supabase does NOT
        // return an error: it returns a fake user with an empty `identities` list and
        // re-sends the confirmation email. Continuing here would create a brand-new
        // church + signup request for a user that does not exist, once per retry.
        if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          throw new Error(
            'This email is already registered. If you have not confirmed it yet, we have sent the confirmation email again. ' +
            'Otherwise, please sign in or use "Recover password".',
          );
        }

        // Small delay to let the handle_new_user trigger finish writing to profiles
        await new Promise((resolve) => setTimeout(resolve, 1000));

        try {
          if (signUpData.signup_type === 'member' && signUpData.church_id) {
            return await this.handleMemberSignup(data, signUpData);
          } else if (signUpData.signup_type === 'admin') {
            return await this.handleAdminSignup(data, signUpData);
          } else {
            // ✅ Defensive: don't create junk signup_requests rows for ambiguous signups
            console.warn(
              'Signup completed but signup_type was ambiguous:',
              signUpData.signup_type,
            );
            return {
              ...data,
              needsEmailConfirmation: !data.user.email_confirmed_at,
              pendingApproval: false,
              message:
                'Account created! Please check your email to confirm your account.',
            };
          }
        } catch (postSignupError) {
          console.error('Post-signup process error:', postSignupError);
          return {
            ...data,
            needsEmailConfirmation: true,
            pendingApproval: signUpData.signup_type === 'admin',
            message:
              'Account created. Please check your email to confirm your account.',
          };
        }
      }),
      tap(() => this.loadingSubject.next(false)),
      catchError((error) => {
        this.loadingSubject.next(false);
        console.error('Sign up error:', error);

        let errorMessage = 'Failed to sign up';

        if (/load failed|failed to fetch|networkerror|respondwith/i.test(error.message || '')) {
          errorMessage =
            'We could not reach the server. Check your internet connection and try again. If a confirmation email arrives, your account was already created.';
        } else if (/rate limit/i.test(error.message || '')) {
          errorMessage = 'Too many emails were requested. Please wait a while and try again.';
        } else if (
          error.message?.includes('User already registered') ||
          error.message?.includes('already been registered') ||
          error.code === '23505'
        ) {
          errorMessage =
            'This email is already registered. Please sign in instead or use "Recover password" if you forgot your password.';
        } else if (error.message?.includes('Database error')) {
          errorMessage = 'Registration error. Please try again.';
        } else if (error.message?.includes('Invalid email')) {
          errorMessage = 'Please provide a valid email address';
        } else if (error.message) {
          errorMessage = error.message;
        }

        return throwError(() => new Error(errorMessage));
      }),
    );
  }

  /** Sends the sign-up confirmation email again (used when sign-in says "Email not confirmed"). */
  async resendConfirmationEmail(email: string): Promise<void> {
    const { error } = await this.supabase.client.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/email-confirmed` },
    });
    if (error) throw new Error(error.message || 'Could not resend the confirmation email');
  }

  private mapPositionToRole(position: string): UserRole {
    const roleMap: Record<string, UserRole> = {
      senior_pastor: 'pastor',
      associate_pastor: 'pastor',
      church_administrator: 'church_admin',
      worship_leader: 'ministry_leader',
      youth_pastor: 'ministry_leader',
      elder: 'elder',
    };

    return roleMap[position] || 'member';
  }

  signInWithGoogle(): Observable<any> {
    return from(
      this.supabase.client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      }),
    ).pipe(
      catchError((error) => {
        console.error('Google sign in error:', error);
        return throwError(() => new Error('Failed to sign in with Google'));
      }),
    );
  }

  async signOut(): Promise<void> {
    try {
      await this.supabase.client.auth.signOut();
      this.currentProfileSubject.next(null);
      this.authReadySubject.next(false);
      if (this.userRolesService) {
        this.userRolesService.clearCurrentUserPermissions();
      }
      if (this.subscriptionService) {
        this.subscriptionService.clearStatus();
      }
      this.router.navigate(['/auth/signin']);
    } catch (error) {
      console.error('Sign out error:', error);
      this.currentProfileSubject.next(null);
      this.authReadySubject.next(false);
      this.router.navigate(['/auth/signin']);
    }
  }

  sendPasswordResetEmail(email: string): Observable<any> {
    return from(
      this.supabase.client.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/reset-password`,
      }),
    ).pipe(
      catchError((error) => {
        console.error('Password reset error:', error);
        return throwError(
          () => new Error('Failed to send password reset email'),
        );
      }),
    );
  }

  updatePassword(newPassword: string): Observable<any> {
    return from(
      this.supabase.client.auth.updateUser({
        password: newPassword,
      }),
    ).pipe(
      catchError((error) => {
        console.error('Password update error:', error);
        return throwError(() => new Error('Failed to update password'));
      }),
    );
  }

  verifyOTP(email: string, token: string): Observable<any> {
    return from(
      this.supabase.client.auth.verifyOtp({
        email,
        token,
        type: 'signup',
      }),
    ).pipe(
      catchError((error) => {
        console.error('OTP verification error:', error);
        return throwError(() => new Error('Failed to verify OTP'));
      }),
    );
  }

  resendOTP(email: string): Observable<any> {
    return from(
      this.supabase.client.auth.resend({
        type: 'signup',
        email,
      }),
    ).pipe(
      catchError((error) => {
        console.error('Resend OTP error:', error);
        return throwError(() => new Error('Failed to resend OTP'));
      }),
    );
  }

  hasRole(roles: string[]): boolean {
    const profile = this.currentProfile;
    return profile ? roles.includes(profile.role) : false;
  }

  isAdmin(): boolean {
    return this.hasRole(['super_admin', 'church_admin']);
  }

  getChurchId(): string | undefined {
    return this.currentProfile?.church_id;
  }

  getCurrentUser() {
    return this.supabase.currentUser;
  }

  async refreshProfile(): Promise<void> {
    const userId = this.getUserId();
    if (!userId) return;

    try {
      const { data, error } = await this.supabase.client
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) throw error;

      if (data) {
        this.currentProfileSubject.next(data);
      }
    } catch (error) {
      console.error('Error refreshing profile:', error);
    }
  }

  getUserId(): string {
    const user = this.getCurrentUser();
    if (!user || !user.id) {
      throw new Error('No authenticated user');
    }
    return user.id;
  }

  getUserRole(): UserRole | null {
    return this.currentProfile?.role || null;
  }

  getUserEmail(): string | null {
    const user = this.getCurrentUser();
    return user?.email || null;
  }

  resetPassword(email: string): Observable<void> {
    return from(
      (async () => {
        const { error } = await this.supabase.client.auth.resetPasswordForEmail(
          email,
          {
            redirectTo: `${window.location.origin}/auth/reset-password`,
          },
        );

        if (error) throw error;
      })(),
    ).pipe(
      catchError((error) => {
        console.error('Password reset error:', error);
        return throwError(
          () =>
            new Error(error.message || 'Failed to send password reset email'),
        );
      }),
    );
  }

  async clearAuthLock(): Promise<void> {
    try {
      await this.supabase.clearSession();
      window.location.reload();
    } catch (error) {
      console.error('Error clearing auth lock:', error);
    }
  }

  approveSignupRequest(requestId: string, churchId?: string): Observable<any> {
    return from(
      this.supabase.callFunction('approve_signup_request', {
        request_id: requestId,
        admin_id: this.getUserId(),
        assign_church_id: churchId || null,
      }),
    ).pipe(
      catchError((error) => {
        console.error('Approve request error:', error);
        return throwError(() => new Error('Failed to approve signup request'));
      }),
    );
  }

  rejectSignupRequest(requestId: string, reason?: string): Observable<any> {
    return from(
      this.supabase.callFunction('reject_signup_request', {
        request_id: requestId,
        admin_id: this.getUserId(),
        reason: reason || null,
      }),
    ).pipe(
      catchError((error) => {
        console.error('Reject request error:', error);
        return throwError(() => new Error('Failed to reject signup request'));
      }),
    );
  }

  getPendingSignupRequests(): Observable<SignupRequest[]> {
    return from(
      this.supabase.query<SignupRequest>('signup_requests', {
        filters: { status: 'pending' },
        select: '*',
        order: { column: 'created_at', ascending: false },
      }),
    ).pipe(
      map(({ data, error }) => {
        if (error) throw error;
        return data || [];
      }),
      catchError((error) => {
        console.error('Get signup requests error:', error);
        return throwError(() => new Error('Failed to load signup requests'));
      }),
    );
  }
}




