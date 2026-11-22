import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { SharedModule } from '../../shared/shared-module';
import { BranchesRoutingModule } from './branches-routing.module';
import { BranchesList } from './components/branches-list/branches-list/branches-list';
import { CreateBranch } from './components/create-branch/create-branch';
import { EditBranch } from './components/edit-branch/edit-branch';
import { BranchDetail } from './components/branch-detail/branch-detail';
import { BranchCompare } from './branch_features_ng/components/branch-compare/branch-compare';
import { BranchRemittance } from './branch_features_ng/components/branch-remittance/branch-remittance';
import { BranchReports } from './branch_features_ng/components/branch-reports/branch-reports';
import { BranchTransfers } from './branch_features_ng/components/branch-transfers/branch-transfers';
import { MemberTransfer } from './branch_features_ng/components/member-transfer/member-transfer';


@NgModule({
  declarations: [BranchesList, CreateBranch, EditBranch, BranchDetail],
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    SharedModule,
    BranchesRoutingModule,
    // standalone components: imported, NEVER declared
    BranchCompare,
    BranchRemittance,
    BranchTransfers,
    BranchReports,
    MemberTransfer,
  ],
})
export class BranchesModule {}