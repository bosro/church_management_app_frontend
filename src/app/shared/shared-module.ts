import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Sidebar } from './components/sidebar/sidebar';
import { Header } from './components/header/header';
import { Loading } from './components/loading/loading';
import { Modal } from './components/modal/modal';
import { Table } from './components/table/table';
import { Card } from './components/card/card';
import { Button } from './components/button/button';
import { InputComponent } from './components/input/input';
import { Chart } from './components/chart/chart';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { Unauthorized } from './components/unauthorized/unauthorized';
import { UpcomingEvents } from './components/upcoming-events/upcoming-events';
import { QuotaGuard } from './components/quota-guard/quota-guard';
import { UpgradeModal } from './components/upgrade-modal/upgrade-modal';
import { AdBanner } from './components/ad-banner/ad-banner';
import { ConfirmModal } from './components/confirm-modal/confirm-modal';
import { SecurityCard } from './components/security-card/security-card';
import { BrandingCard } from './components/branding-card/branding-card';
// PlanLimitsCard is STANDALONE: it is imported by the modules that use it (e.g. FinanceModule), never declared here.

@NgModule({
  declarations: [
    Sidebar,
    Header,
    Loading,
    Modal,
    Table,
    Card,
    Button,
    InputComponent,
    Chart,
    Unauthorized,
    UpcomingEvents,
    QuotaGuard,
    UpgradeModal,
    AdBanner,
    ConfirmModal,
  ],
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  exports: [
    Sidebar,
    Header,
    Loading,
    Modal,
    Table,
    Card,
    Button,
    InputComponent,
    Chart,
    ReactiveFormsModule,
    FormsModule,
    UpcomingEvents,
    UpgradeModal,
    AdBanner,
    ConfirmModal
  ],
})
export class SharedModule {}