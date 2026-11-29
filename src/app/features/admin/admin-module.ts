// src/app/features/admin/admin-module.ts  ← FULL REPLACEMENT
import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterModule, Routes } from '@angular/router';
import { RoleGuard } from '../../core/guards/role-guard';
import { SharedModule } from '../../shared/shared-module';

import { AdminLayout }         from './admin-layout/admin-layout';
import { SuperAdminDashboard } from './super-admin-dashboard/super-admin-dashboard';
import { SignupRequests }       from './signup-requests/signup-requests';
import { Users }               from './users/users/users';
import { Churches }            from './churches/churches';
import { Plans }               from './plans/plans';
import { Finance } from './admin-layout/finance/finance';
import { SmsSettings } from './sms-settings/sms-settings';
import { SenderIdRequestsPage } from './sender-id-requests/sender-id-requests';
import { SmsCredits } from './sms-credits/sms-credits';
import { AuditLog } from './audit-log/audit-log';
import { PaymentReconciliation } from './payment-reconciliation/payment-reconciliation';

const routes: Routes = [
  {
    path: '',
    component: AdminLayout,
    canActivate: [RoleGuard],
    data: { roles: ['super_admin'] },
    children: [
      { path: 'dashboard',        component: SuperAdminDashboard },
      { path: 'signup-requests',  component: SignupRequests      },
      { path: 'users',            component: Users               },
      { path: 'churches', loadComponent: () => import('./churches/all-churches').then(m => m.AllChurchesComponent) },
      { path: 'plans',            component: Plans               },
      { path: 'finance',          component: Finance   }, 
      { path: 'visitors', loadComponent: () => import('./visitors/visitors').then(m => m.VisitorsComponent) },
      { path: 'support', loadComponent: () => import('./support-inbox/support-inbox').then(m => m.SupportInboxComponent) },
      { path: 'tutorials', loadComponent: () => import('./tutorials/tutorials-admin').then(m => m.TutorialsAdminComponent) },
      { path: 'sms-settings', component: SmsSettings },
      { path: 'sender-id-requests', component: SenderIdRequestsPage },
      { path: 'sms-credits', component: SmsCredits },
      { path: 'audit-log', component: AuditLog },
      { path: 'payment-reconciliation', component: PaymentReconciliation },
      { path: '',                 redirectTo: 'dashboard', pathMatch: 'full' },
    ],
  },
];

@NgModule({
  declarations: [
    AdminLayout,
    SuperAdminDashboard,
    SignupRequests,
    Users,
    Churches,
    Plans,
    Finance,
    SmsSettings,   // ← NEW
    SenderIdRequestsPage,
    SmsCredits,
    AuditLog,
    PaymentReconciliation,
  ],
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    SharedModule,
    RouterModule.forChild(routes),
  ],
})
export class AdminModule {}
