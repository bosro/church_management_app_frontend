import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MemberList } from './components/member-list/member-list';
import { MemberDetail } from './components/member-detail/member-detail';
import { AddMember } from './components/add-member/add-member';
import { ImportMembers } from './components/import-members/import-members';
import { MembersRoutingModule } from './members-routing.module';
import { ReactiveFormsModule } from '@angular/forms';
import { SharedModule } from '../../shared/shared-module';
import { EditMember } from './components/edit-member/edit-member';
import { RegistrationLinks } from './components/registration-links/registration-links';
import { QrCodeComponent } from 'ng-qrcode';
import { GhanaCardUpload } from './components/ghana-card-upload/ghana-card-upload';
import { ImportFixRowsComponent } from './components/import-members/import-fix-rows';

@NgModule({
  declarations: [
    MemberList,
    MemberDetail,
    AddMember,
    ImportMembers,
    EditMember,
    RegistrationLinks,
    GhanaCardUpload,
  ],
  imports: [
    CommonModule,
    ReactiveFormsModule,
    SharedModule,
    MembersRoutingModule,
    QrCodeComponent,
    ImportFixRowsComponent
  ],
})
export class MembersModule {}
