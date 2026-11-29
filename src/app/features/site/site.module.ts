import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Routes } from '@angular/router';
import { AuthGuard } from '../../core/guards/auth-guard';

import { PageShellComponent } from '../../shared/page-shell/page-shell';
import { WebSermonManagerComponent } from '../web-sermons/web-sermon-manager';
import { ChurchSite } from './church-site/church-site';
import { SiteEditor } from './site-editor/site-editor';

const routes: Routes = [
  { path: 'website-builder', component: SiteEditor, canActivate: [AuthGuard] },
  // all sermons of a church website, e.g. /gracechapel/sermons  (must stay ABOVE ':slug')
  { path: ':slug/sermons', loadComponent: () => import('./church-sermons').then((m) => m.ChurchSermonsComponent) },
  { path: ':slug', component: ChurchSite },
];

@NgModule({
  declarations: [ChurchSite, SiteEditor],
  imports: [CommonModule, FormsModule, PageShellComponent, WebSermonManagerComponent, RouterModule.forChild(routes)],
})
export class SiteModule {}
