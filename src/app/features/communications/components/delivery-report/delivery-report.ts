import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  CommunicationsService,
  DeliveryReport,
} from '../../services/communications';
import { Communication } from '../../../../models/communication.model';

/**
 * Delivery report for one message: how many got it, who did NOT (with the reason) and who was
 * never tried (e.g. the internet dropped). "Retry" sends only to those people — nobody gets it twice.
 *
 * STANDALONE: add it to the `imports` of the module that declares your communications list
 * (never to `declarations`), then use:
 *   <app-delivery-report [comm]="comm" (finished)="loadCommunications()"></app-delivery-report>
 */
@Component({
  selector: 'app-delivery-report',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="dr">
      <div class="dr-head">
        <strong>Delivery report</strong>
        <button type="button" class="dr-link" (click)="load()" [disabled]="loading || retrying">Refresh</button>
      </div>

      <p *ngIf="loading" class="dr-muted">Loading…</p>
      <p *ngIf="error" class="dr-err">{{ error }}</p>

      <ng-container *ngIf="report && !loading">
        <div class="dr-stats">
          <span class="ok">Delivered: {{ delivered }}</span>
          <span class="bad" *ngIf="failedCount > 0">Failed: {{ failedCount }}</span>
          <span class="warn" *ngIf="report.unsent > 0">Not tried yet: {{ report.unsent }}</span>
          <span class="dr-muted">of {{ report.total }} recipients</span>
        </div>

        <button *ngIf="canRetry" type="button" class="dr-retry" (click)="retry()" [disabled]="retrying">
          {{ retrying ? 'Sending…' : 'Retry ' + (failedCount + report.unsent) + ' unsent' }}
        </button>
        <p *ngIf="!canRetry && !loading" class="dr-muted">Everyone with a phone number / email has received it.</p>

        <table *ngIf="report.failures.length" class="dr-table">
          <thead><tr><th>Name</th><th>Via</th><th>Contact</th><th>Reason</th></tr></thead>
          <tbody>
            <tr *ngFor="let f of report.failures">
              <td>{{ f.name || '—' }}</td>
              <td>{{ f.channel === 'sms' ? 'SMS' : 'Email' }}</td>
              <td>{{ f.contact || '—' }}</td>
              <td>{{ f.error || 'Unknown' }}</td>
            </tr>
          </tbody>
        </table>
      </ng-container>
    </div>
  `,
  styles: [`
    .dr { border: 1px solid #e5e7eb; border-radius: 10px; padding: 12px 14px; margin-top: 10px; background: #fff; font-size: 13px; }
    .dr-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
    .dr-link { background: none; border: 0; color: #4f46e5; cursor: pointer; font-size: 12px; }
    .dr-stats { display: flex; gap: 12px; flex-wrap: wrap; margin: 6px 0 10px; font-weight: 600; }
    .ok { color: #047857; } .bad { color: #b91c1c; } .warn { color: #b45309; }
    .dr-muted { color: #6b7280; font-weight: 400; margin: 4px 0; }
    .dr-err { color: #b91c1c; }
    .dr-retry { background: #4f46e5; color: #fff; border: 0; border-radius: 8px; padding: 8px 14px; cursor: pointer; font-weight: 600; }
    .dr-retry[disabled] { opacity: .6; cursor: default; }
    .dr-table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    .dr-table th, .dr-table td { text-align: left; padding: 6px 8px; border-bottom: 1px solid #f1f5f9; }
    .dr-table th { color: #6b7280; font-weight: 600; }
  `],
})
export class DeliveryReportComponent implements OnChanges {
  @Input({ required: true }) comm!: Communication;
  @Output() finished = new EventEmitter<void>();

  report: DeliveryReport | null = null;
  loading = false;
  retrying = false;
  error = '';

  constructor(private communicationsService: CommunicationsService) {}

  ngOnChanges(): void { this.load(); }

  get delivered(): number { return (this.report?.sms.sent ?? 0) + (this.report?.email.sent ?? 0); }
  get failedCount(): number { return (this.report?.sms.failed ?? 0) + (this.report?.email.failed ?? 0); }
  get canRetry(): boolean { return !!this.report && (this.failedCount > 0 || this.report.unsent > 0); }

  async load(): Promise<void> {
    if (!this.comm?.id) return;
    this.loading = true; this.error = '';
    try { this.report = await this.communicationsService.getDelivery(this.comm.id); }
    catch (e: any) { this.error = e?.message || 'Could not load the delivery report.'; }
    this.loading = false;
  }

  retry(): void {
    if (!this.canRetry || this.retrying) return;
    this.retrying = true; this.error = '';
    this.communicationsService
      .sendWithProgress(this.comm.id, this.comm.communication_type, this.comm.title, true)
      .subscribe({
        next: (p) => { if (p.done) { this.retrying = false; this.load(); this.finished.emit(); } },
        error: (e) => { this.retrying = false; this.error = e?.message || 'Retry failed'; this.load(); this.finished.emit(); },
      });
  }
}