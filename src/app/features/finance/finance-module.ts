import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { GivingList } from './components/giving-list/giving-list';
import { RecordGiving } from './components/record-giving/record-giving';
import { Pledges } from './components/pledges/pledges';
import { FinanceReports } from './components/finance-reports/finance-reports';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { FinanceRoutingModule } from './finance-routing.module';
import { SharedModule } from '../../shared/shared-module';
import { FinanceOverview } from './components/finance-overview/finance-overview/finance-overview';
import { CategoriesManagement } from './components/categories-management/categories-management/categories-management';
import { CreatePledge } from './components/create-pledge/create-pledge/create-pledge';
import { PledgeDetails } from './pledge-details/pledge-details';
import { FinanceRevenueChart } from './components/finance-revenue-chart/finance-revenue-chart';
import { CategoryExpenses } from './components/category-expenses/category-expenses';
import { PaymentLinks } from './components/payment-links/payment-links';
import { WithdrawalRequests } from './components/withdrawal-requests/withdrawal-requests';
import { QrCodeComponent } from 'ng-qrcode';
import { TreasurerAccess } from './components/treasurer-access/treasurer-access';
import { WelfareDetail } from './components/welfare-detail/welfare-detail';
import { WelfareList } from './components/welfare-list/welfare-list';
import { PlanLimitsCard } from '../../shared/components/plan-limits-card/plan-limits-card';
import { RecentPaymentsComponent } from './components/recent-payments/recent-payments';



@NgModule({
  declarations: [
    GivingList,
    TreasurerAccess,
    RecordGiving,
    Pledges,
    FinanceReports,
    FinanceOverview,
    CreatePledge,
    CategoriesManagement,
    PledgeDetails,
    FinanceRevenueChart,
    CategoryExpenses,
    PaymentLinks,
    WithdrawalRequests,
    WelfareDetail,
    WelfareList
  ],
  imports: [
    CommonModule,
    ReactiveFormsModule,
    FormsModule,
    SharedModule,
    QrCodeComponent,
    FinanceRoutingModule,
    PlanLimitsCard,
    RecentPaymentsComponent
  ],
  exports: [
    FinanceRevenueChart
  ]
})
export class FinanceModule { }





