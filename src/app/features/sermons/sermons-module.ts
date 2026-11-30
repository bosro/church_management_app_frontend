import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { SermonsRoutingModule } from './sermons-routing.module';
import { SharedModule } from '../../shared/shared-module';
import { SermonsList } from './components/sermons-list/sermons-list';
import { CreateSermon } from './components/create-sermon/create-sermon';
import { EditSermon } from './components/edit-sermon/edit-sermon';
import { SermonDetail } from './components/sermon-detail/sermon-detail';
import { SermonFilesComponent } from './components/sermon-files/sermon-files';
import { MediaUploadComponent } from './components/media-upload/media-upload';

@NgModule({
  declarations: [SermonsList, CreateSermon, EditSermon, SermonDetail],
  imports: [
    CommonModule,
    ReactiveFormsModule,
    FormsModule,
    SharedModule,
    SermonsRoutingModule,
    SermonFilesComponent,
    MediaUploadComponent
  ],
})
export class SermonsModule {}
