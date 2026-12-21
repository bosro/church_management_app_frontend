import { Component, OnInit } from '@angular/core';
import { AdminService, UserWithChurch } from '../../services/admin.service';
import { Church } from '../../../../models/church.model';
import { AuthService } from '../../../../core/services/auth';

@Component({
  selector: 'app-admin-users',
  templateUrl: './users.html',
  standalone: false,
  styleUrls: ['./users.scss'],
})
export class Users implements OnInit {
  users: UserWithChurch[] = [];
  filteredUsers: UserWithChurch[] = [];
  churches: Church[] = []; // ✅ NEW
  loading = false;
  searchTerm = '';
  selectedRole = 'all';
  selectedStatus = 'all';

  // ✅ NEW: Edit modal state
  showEditModal = false;
  selectedUser: UserWithChurch | null = null;
  editForm = {
    role: '',
    church_id: '',
    is_active: true,
  };
  processing = false;

  errorMessage = '';
  successMessage = '';

  roleOptions = [
    { value: 'all', label: 'All Roles' },
    { value: 'super_admin', label: 'Super Admin' },
    { value: 'church_admin', label: 'Church Admin' },
    { value: 'pastor', label: 'Pastor' },
    { value: 'finance_officer', label: 'Finance Officer' },
    { value: 'ministry_leader', label: 'Ministry Leader' },
    { value: 'group_leader', label: 'Group Leader' },
    { value: 'elder', label: 'Elder' },
    { value: 'member', label: 'Member' },
  ];

  statusOptions = [
    { value: 'all', label: 'All Status' },
    { value: 'active', label: 'Active' },
    { value: 'inactive', label: 'Inactive' },
    { value: 'unverified', label: 'Email not confirmed' },
    { value: 'pending', label: 'Pending approval' },
    { value: 'attention', label: 'Needs attention' },
  ];

  // email-confirmation info from auth.users (filled by the admin_user_auth_status RPC)
  authStatus: Record<string, { email_confirmed_at: string | null; last_sign_in_at: string | null }> = {};
  authStatusLoaded = false;

  showVerifyModal = false;
  userToVerify: UserWithChurch | null = null;
  verifying = false;
  resendingId = '';

  showProvisionModal = false;
  provisionUserId = '';
  provisionForm = {
    church_name: '',
    church_location: 'Ghana',
    church_size: '',
  };
  provisioning = false;

  showDeleteModal = false;
  userToDelete: UserWithChurch | null = null;
  deleting = false;

  constructor(
    private adminService: AdminService,
    private authService: AuthService,
  ) {}

  ngOnInit(): void {
    this.loadUsers();
    this.loadChurches(); // ✅ NEW
  }

  loadUsers(): void {
    this.loading = true;
    this.errorMessage = '';

    this.adminService.getAllUsers().subscribe({
      next: (data) => {
        this.users = data;
        this.applyFilters();
        this.loading = false;
        this.loadAuthStatuses();
      },
      error: (error) => {
        this.errorMessage = error.message || 'Failed to load users';
        this.loading = false;
      },
    });
  }

  /** Loads who has really confirmed their email. If the SQL has not been run yet, the page still works. */
  loadAuthStatuses(): void {
    this.adminService.getAuthStatuses().subscribe({
      next: (map) => {
        this.authStatus = map;
        this.authStatusLoaded = true;
        this.applyFilters();
      },
      error: (error) => {
        console.error('Could not load email confirmation status:', error);
        this.authStatusLoaded = false;
      },
    });
  }

  isUnconfirmed(user: UserWithChurch): boolean {
    if (!this.authStatusLoaded) return false;
    const s = this.authStatus[user.id];
    return !!s && !s.email_confirmed_at;
  }

  isPending(user: UserWithChurch): boolean {
    return (user.approval_status || 'pending') === 'pending';
  }

  needsAttention(user: UserWithChurch): boolean {
    return this.isUnconfirmed(user) || this.isPending(user) || !user.is_active;
  }

  needsVerification(user: UserWithChurch): boolean {
    return this.isUnconfirmed(user) || this.isPending(user);
  }

  openVerifyModal(user: UserWithChurch): void {
    this.userToVerify = user;
    this.showVerifyModal = true;
    this.errorMessage = '';
  }

  closeVerifyModal(): void {
    this.showVerifyModal = false;
    this.userToVerify = null;
  }

  confirmVerifyUser(): void {
    if (!this.userToVerify) return;
    this.verifying = true;
    this.errorMessage = '';

    this.adminService.verifyUser(this.userToVerify.id).subscribe({
      next: () => {
        this.successMessage = `${this.userToVerify?.email} verified, approved and activated.`;
        this.verifying = false;
        this.closeVerifyModal();
        this.loadUsers();
        setTimeout(() => (this.successMessage = ''), 4000);
      },
      error: (error) => {
        this.errorMessage = error.message || 'Failed to verify user';
        this.verifying = false;
      },
    });
  }

  resendConfirmation(user: UserWithChurch): void {
    this.resendingId = user.id;
    this.errorMessage = '';
    this.adminService.resendConfirmationEmail(user.email).subscribe({
      next: () => {
        this.successMessage = `Confirmation email sent to ${user.email}.`;
        this.resendingId = '';
        setTimeout(() => (this.successMessage = ''), 4000);
      },
      error: (error) => {
        this.errorMessage = error.message || 'Could not resend the email';
        this.resendingId = '';
        setTimeout(() => (this.errorMessage = ''), 5000);
      },
    });
  }

  // ✅ NEW: Load churches for dropdown
  loadChurches(): void {
    this.adminService.getAllChurches().subscribe({
      next: (data) => {
        this.churches = data.filter((c) => c.is_active);
      },
      error: (error) => {
        console.error('Failed to load churches:', error);
      },
    });
  }

  applyFilters(): void {
    this.filteredUsers = this.users.filter((user) => {
      const matchesSearch =
        !this.searchTerm ||
        user.full_name.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
        user.email.toLowerCase().includes(this.searchTerm.toLowerCase());

      const matchesRole =
        this.selectedRole === 'all' || user.role === this.selectedRole;

      const matchesStatus =
        this.selectedStatus === 'all' ||
        (this.selectedStatus === 'active' && user.is_active) ||
        (this.selectedStatus === 'inactive' && !user.is_active) ||
        (this.selectedStatus === 'unverified' && this.isUnconfirmed(user)) ||
        (this.selectedStatus === 'pending' && this.isPending(user)) ||
        (this.selectedStatus === 'attention' && this.needsAttention(user));

      return matchesSearch && matchesRole && matchesStatus;
    });
  }

  onSearchChange(): void {
    this.applyFilters();
  }

  onRoleChange(): void {
    this.applyFilters();
  }

  onStatusChange(): void {
    this.applyFilters();
  }

  // ✅ NEW: Open edit modal
  openEditModal(user: UserWithChurch): void {
    this.selectedUser = user;
    this.editForm = {
      role: user.role,
      church_id: user.church_id || '',
      is_active: user.is_active,
    };
    this.showEditModal = true;
    this.errorMessage = '';
  }

  // ✅ NEW: Close edit modal
  closeEditModal(): void {
    this.showEditModal = false;
    this.selectedUser = null;
  }

  // ✅ NEW: Update user
  updateUser(): void {
    if (!this.selectedUser) return;

    this.processing = true;
    this.errorMessage = '';

    // Update role
    this.adminService
      .updateUserRole(this.selectedUser.id, this.editForm.role)
      .subscribe({
        next: () => {
          // Update church assignment if changed
          if (this.editForm.church_id !== this.selectedUser!.church_id) {
            this.updateUserChurch();
          } else {
            this.finishUpdate();
          }
        },
        error: (error) => {
          this.errorMessage = error.message || 'Failed to update user role';
          this.processing = false;
        },
      });
  }

  // ✅ NEW: Update church assignment
  private updateUserChurch(): void {
    if (!this.selectedUser) return;

    this.adminService
      .updateUserChurch(this.selectedUser.id, this.editForm.church_id || null)
      .subscribe({
        next: () => {
          this.finishUpdate();
        },
        error: (error) => {
          this.errorMessage =
            error.message || 'Failed to update church assignment';
          this.processing = false;
        },
      });
  }

  // ✅ NEW: Finish update
  private finishUpdate(): void {
    this.successMessage = 'User updated successfully!';
    this.processing = false;
    this.closeEditModal();
    this.loadUsers();
    setTimeout(() => (this.successMessage = ''), 3000);
  }

  toggleUserStatus(user: UserWithChurch): void {
    const newStatus = !user.is_active;

    // Activating someone who is unconfirmed or still pending would not let them in,
    // so run the full verify + approve + activate instead.
    if (newStatus && this.needsVerification(user)) {
      this.openVerifyModal(user);
      return;
    }

    this.adminService.toggleUserStatus(user.id, newStatus).subscribe({
      next: () => {
        user.is_active = newStatus;
        this.successMessage = `User ${newStatus ? 'activated' : 'deactivated'} successfully`;
        setTimeout(() => (this.successMessage = ''), 3000);
      },
      error: (error) => {
        this.errorMessage = error.message || 'Failed to update user status';
        setTimeout(() => (this.errorMessage = ''), 3000);
      },
    });
  }

  getRoleBadgeClass(role: string): string {
    const roleMap: { [key: string]: string } = {
      super_admin: 'badge-super-admin',
      church_admin: 'badge-admin',
      pastor: 'badge-pastor',
      finance_officer: 'badge-finance',
      ministry_leader: 'badge-ministry',
      group_leader: 'badge-group',
      elder: 'badge-elder',
      member: 'badge-member',
    };
    return roleMap[role] || 'badge-default';
  }

  // Add these methods
  openProvisionModal(user: UserWithChurch): void {
    this.provisionUserId = user.id;
    this.provisionForm = {
      church_name: '',
      church_location: 'Ghana',
      church_size: '',
    };
    this.showProvisionModal = true;
    this.errorMessage = '';
  }

  closeProvisionModal(): void {
    this.showProvisionModal = false;
    this.provisionUserId = '';
  }

  provisionChurch(): void {
    if (!this.provisionForm.church_name.trim()) {
      this.errorMessage = 'Church name is required';
      return;
    }

    this.provisioning = true;
    this.errorMessage = '';

    this.adminService
      .provisionChurchForUser(
        this.provisionUserId,
        this.provisionForm.church_name,
        this.provisionForm.church_location,
        this.provisionForm.church_size || undefined,
      )
      .subscribe({
        next: (result) => {
          if (result?.success === false) {
            this.errorMessage = result.message || 'Failed to provision church';
          } else {
            this.successMessage = 'Church created and linked successfully!';
            this.closeProvisionModal();
            this.loadUsers();
            setTimeout(() => (this.successMessage = ''), 3000);
          }
          this.provisioning = false;
        },
        error: (error) => {
          this.errorMessage = error.message || 'Failed to provision church';
          this.provisioning = false;
        },
      });
  }

  isAdminRole(role: string): boolean {
    return [
      'church_admin',
      'pastor',
      'ministry_leader',
      'elder',
      'finance_officer',
    ].includes(role);
  }

  openDeleteModal(user: UserWithChurch): void {
    // Prevent deleting super_admin accounts
    if (user.role === 'super_admin') {
      this.errorMessage = 'Super admin accounts cannot be deleted.';
      setTimeout(() => (this.errorMessage = ''), 3000);
      return;
    }
    this.userToDelete = user;
    this.showDeleteModal = true;
    this.errorMessage = '';
  }

  closeDeleteModal(): void {
    this.showDeleteModal = false;
    this.userToDelete = null;
  }

  confirmDeleteUser(): void {
    if (!this.userToDelete) return;

    this.deleting = true;
    this.errorMessage = '';

    this.adminService.deleteUserCompletely(this.userToDelete.id).subscribe({
      next: () => {
        this.successMessage = `User deleted successfully.`;
        this.deleting = false;
        this.closeDeleteModal();
        this.loadUsers();
        setTimeout(() => (this.successMessage = ''), 3000);
      },
      error: (error) => {
        this.errorMessage = error.message || 'Failed to delete user';
        this.deleting = false;
      },
    });
  }

  formatDate(date: string): string {
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  get activeUsersCount(): number {
    return this.users.filter((u) => u.is_active).length;
  }

  get attentionCount(): number {
    return this.users.filter((u) => this.needsAttention(u)).length;
  }

  get inactiveUsersCount(): number {
    return this.users.filter((u) => !u.is_active).length;
  }
}