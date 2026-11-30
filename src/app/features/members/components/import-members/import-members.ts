// src/app/features/members/components/import-members/import-members.component.ts
// CHANGES vs original:
// 1. handleError() added — same pattern as AddMember, catches QUOTA_EXCEEDED prefix
// 2. uploadFile() calls handleError() instead of setting errorMessage directly
// 3. showUpgradeModal + upgradeModalTrigger state added
// 4. app-upgrade-modal added to template (see import-members.html patch below)
// Everything else is identical to your original.

import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { MemberService } from '../../services/member.service';
import { AuthService } from '../../../../core/services/auth';
import { PermissionService } from '../../../../core/services/permission.service';

interface ImportError {
  message: string;
  type: 'duplicate' | 'missing_name' | 'invalid_email' | 'quota_exceeded' | 'other';
}

interface ImportResults {
  success: number;
  failed: number;
  errors: ImportError[];
}

@Component({
  selector: 'app-import-members',
  standalone: false,
  templateUrl: './import-members.html',
  styleUrl: './import-members.scss',
})
export class ImportMembers implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  selectedFile: File | null = null;
  uploading = false;
  uploadProgress = 0;
  errorMessage = '';
  successMessage = '';
  importResults: ImportResults | null = null;

  dragOver = false;

  // ── Upgrade modal (quota exceeded during import) ──────────────────
  showUpgradeModal = false;
  upgradeModalTrigger = '';

  canImport = false;

  fixTouched = false;

  constructor(
    private memberService: MemberService,
    private authService: AuthService,
    private router: Router,
    public permissionService: PermissionService,
  ) { }

  ngOnInit(): void {
    this.checkPermissions();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private checkPermissions(): void {
    this.canImport =
      this.permissionService.isAdmin || this.permissionService.members.import;

    if (!this.canImport) {
      this.router.navigate(['/unauthorized']);
    }
  }

  // ── Error handler — mirrors AddMember.handleError() ─────────────────
  handleError(error: any): void {
    const msg: string = error?.message || 'An error occurred';

    if (msg.startsWith('QUOTA_EXCEEDED:')) {
      // Format: QUOTA_EXCEEDED:members:current:limit\n<human message>
      const parts = msg.split(':');
      const current = parts[2];
      const limit = parts[3]?.split('\n')[0];

      this.upgradeModalTrigger =
        `You've reached the ${limit} member limit on your current plan. ` +
        `You currently have ${current} members. ` +
        `Upgrade your plan to import more members.`;
      this.showUpgradeModal = true;
      this.errorMessage = '';
    } else {
      this.errorMessage = msg;
    }
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.dragOver = true;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.dragOver = false;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.dragOver = false;

    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      this.handleFileSelection(files[0]);
    }
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.handleFileSelection(input.files[0]);
    }
  }

  private handleFileSelection(file: File): void {
    const validExtensions = ['.csv', '.CSV', '.xlsx', '.XLSX', '.xls', '.XLS'];
    const fileExtension = file.name.substring(file.name.lastIndexOf('.'));

    if (!validExtensions.includes(fileExtension)) {
      this.errorMessage = 'Please select a CSV or Excel file (.csv, .xlsx, .xls)';
      setTimeout(() => (this.errorMessage = ''), 3000);
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      this.errorMessage = 'File size must be less than 10MB';
      setTimeout(() => (this.errorMessage = ''), 3000);
      return;
    }

    if (file.size === 0) {
      this.errorMessage = 'The selected file is empty';
      setTimeout(() => (this.errorMessage = ''), 3000);
      return;
    }

    this.selectedFile = file;
    this.errorMessage = '';
    this.importResults = null;
    this.showUpgradeModal = false;
    this.upgradeModalTrigger = '';
  }

  removeFile(): void {
    this.selectedFile = null;
    this.importResults = null;
    this.errorMessage = '';
    this.successMessage = '';
    this.uploadProgress = 0;
    this.showUpgradeModal = false;
    this.upgradeModalTrigger = '';
    this.fixTouched = false;
  }


  onRowSaved(rowNo: number): void {
    if (!this.importResults) return;
    this.fixTouched = true;
    this.importResults.errors = this.importResults.errors.filter((e) => !e.message.startsWith(`Row ${rowNo}:`));
    this.importResults.success++;
    this.importResults.failed = Math.max(0, this.importResults.failed - 1);
    this.successMessage = `Successfully imported ${this.importResults.success} member${this.importResults.success > 1 ? 's' : ''}!`;
    if (!this.importResults.failed) this.errorMessage = '';
  }

  uploadFile(): void {
    if (!this.selectedFile) return;

    this.uploading = true;
    this.uploadProgress = 0;
    this.errorMessage = '';
    this.successMessage = '';
    this.showUpgradeModal = false;

    const progressInterval = setInterval(() => {
      if (this.uploadProgress < 90) {
        this.uploadProgress += 10;
      }
    }, 200);

    this.memberService
      .importMembersFromCSV(this.selectedFile)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (results) => {
          clearInterval(progressInterval);
          this.uploadProgress = 100;
          this.uploading = false;

          this.importResults = {
            success: results.success,
            failed: results.failed,
            errors: results.errors.map((e) => {
              const msg = `Row ${e.row}: ${e.error}`;
              let type: ImportError['type'] = 'other';
              if (e.error.includes('already exists')) type = 'duplicate';
              else if (
                e.error.includes('First name') ||
                e.error.includes('Last name') ||
                e.error.includes('required')
              ) type = 'missing_name';
              else if (
                e.error.includes('email') ||
                e.error.includes('email format')
              ) type = 'invalid_email';
              return { message: msg, type };
            }),
          };

          if (results.success > 0) {
            this.successMessage = `Successfully imported ${results.success} member${results.success > 1 ? 's' : ''}!`;
          }

          if (results.failed > 0) {
            this.errorMessage = `${results.failed} row${results.failed > 1 ? 's' : ''} failed to import. See details below.`;
          }
        },
        error: (error) => {
          clearInterval(progressInterval);
          this.uploading = false;
          this.uploadProgress = 0;
          // ── CHANGED: route through handleError instead of setting directly
          this.handleError(error);
        },
      });
  }

  downloadTemplate(): void {
    const headers = [
      'First Name*',
      'Last Name*',
      'Email',
      'Phone',
      'Gender',
      'Date of Birth (YYYY-MM-DD)',
      'Address',
      'City',
      'Join Date* (YYYY-MM-DD)',
    ];

    const sampleRow = [
      'John', 'Doe', 'john.doe@example.com', '0201234567',
      'male', '1990-01-15', '123 Main St', 'Accra', '2024-01-01',
    ];

    const instructionRows = [
      '# Instructions:',
      '# 1. Fields marked with * are required',
      '# 2. Date format must be YYYY-MM-DD (e.g., 2024-01-15)',
      '# 3. Phone numbers should be 10 digits (e.g., 0201234567)',
      '# 4. Gender should be: male, female, or other',
      '# 5. Remove these instruction rows before importing',
      '#',
    ];

    const csv = [
      ...instructionRows,
      headers.join(','),
      sampleRow.join(','),
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `member_import_template_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  }

  cancel(): void {
    if (this.uploading) {
      if (confirm('Import is in progress. Are you sure you want to cancel?')) {
        this.router.navigate(['main/members']);
      }
    } else {
      this.router.navigate(['main/members']);
    }
  }

  goToMembers(): void {
    this.router.navigate(['main/members']);
  }

  formatFileSize(bytes: number): string {
    if (bytes < 1024) return bytes + ' bytes';
    else if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
    else return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }
}
