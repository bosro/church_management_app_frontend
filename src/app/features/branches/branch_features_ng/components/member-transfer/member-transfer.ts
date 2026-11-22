// src/app/features/branches/components/member-transfer/member-transfer.ts   (STANDALONE dialog)
// Use:  <app-member-transfer *ngIf="transferMember" [member]="transferMember" (closed)="transferMember = null" (done)="onTransferred()"></app-member-transfer>
import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { BranchOpsService, SimpleBranch } from '../../services/branch-ops.service';

import { BRANCH_OPS_CSS } from '../../branch-ops.styles';
import { CommunicationsService } from '../../../../communications/services/communications';
import { PermissionService } from '../../../../../core/services/permission.service';

export interface TransferableMember { id: string; first_name: string; last_name: string; branch_id?: string | null; }

@Component({
  selector: 'app-member-transfer',
  standalone: true,
  imports: [CommonModule, FormsModule],
  styles: [BRANCH_OPS_CSS],
  template: `
  <div class="bo-modal" (click)="close()">
    <div class="box" (click)="$event.stopPropagation()">
      <h3>Transfer {{ member.first_name }} {{ member.last_name }}</h3>
      <div class="err" *ngIf="error">{{ error }}</div>
      <div class="okmsg" *ngIf="info">{{ info }}</div>

      <label>Move to</label>
      <select [(ngModel)]="toBranch">
        <option [ngValue]="''">Select a destination…</option>
        <option *ngIf="member.branch_id" [ngValue]="'__hq__'">Headquarters (no branch)</option>
        <option *ngFor="let b of branches" [ngValue]="b.id" [disabled]="b.id === member.branch_id">{{ b.name }}{{ b.id === member.branch_id ? ' (current)' : '' }}</option>
      </select>

      <label>Reason (optional)</label>
      <textarea [(ngModel)]="reason" placeholder="e.g. Relocated to Kumasi for work"></textarea>

      <label *ngIf="canSms" style="font-weight:500">
        <input type="checkbox" [(ngModel)]="notify" style="width:auto"> Send the member an SMS about the move
      </label>

      <div class="row">
        <button class="bo-btn sec" (click)="close()" [disabled]="busy">Cancel</button>
        <button class="bo-btn" (click)="save()" [disabled]="busy || !toBranch">{{ busy ? 'Moving…' : 'Transfer' }}</button>
      </div>
    </div>
  </div>`,
})
export class MemberTransfer implements OnInit {
  @Input() member!: TransferableMember;
  @Output() closed = new EventEmitter<void>();
  @Output() done = new EventEmitter<void>();

  branches: SimpleBranch[] = [];
  toBranch: string = '';
  reason = '';
  notify = false;
  busy = false;
  error = '';
  info = '';
  canSms = false;

  constructor(
    private ops: BranchOpsService,
    private comms: CommunicationsService,
    private permissions: PermissionService,
  ) {}

  async ngOnInit(): Promise<void> {
    this.canSms = !!(this.permissions.isAdmin || this.permissions.communications.send);
    try { this.branches = (await this.ops.branches()).filter((b) => b.is_active !== false); }
    catch (e: any) { this.error = e?.message || 'Could not load branches'; }
  }

  close(): void { if (!this.busy) this.closed.emit(); }

  async save(): Promise<void> {
    this.busy = true; this.error = ''; this.info = '';
    try {
      const target = this.toBranch === '__hq__' ? null : this.toBranch;
      const res = await this.ops.transferMember(this.member.id, target, this.reason);
      if (this.notify) {
        try {
          const c = await firstValueFrom(this.comms.createCommunication({
            title: 'Branch transfer',
            message: `Dear {first_name}, you have been moved to ${res.to}. We are glad to have you there. God bless you. - {church_name}`,
            communication_type: 'sms',
            target_audience: 'member',
            target_member_id: this.member.id,
          }));
          await firstValueFrom(this.comms.sendCommunication(c.id));
        } catch (e: any) {
          this.info = 'Member moved, but the SMS could not be sent: ' + (e?.message || 'unknown error');
          this.busy = false; this.done.emit(); return;
        }
      }
      this.busy = false;
      this.done.emit();
      this.closed.emit();
    } catch (e: any) {
      this.error = e?.message || 'Transfer failed';
      this.busy = false;
    }
  }
}
