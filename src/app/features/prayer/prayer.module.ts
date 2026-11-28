import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { PrayerRequestsComponent } from './prayer-requests/prayer-requests';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared-module';


const routes: Routes = [
    {
        path: '',
        redirectTo: 'requests',
        pathMatch: 'full',
    },

    {
        path: 'requests',
        component: PrayerRequestsComponent,
    },
]

@NgModule({
    declarations: [],
    imports: [
        CommonModule,
        ReactiveFormsModule,
        FormsModule,
        SharedModule,
        RouterModule.forChild(routes),
        PrayerRequestsComponent

    ],
    exports: [RouterModule],
})
export class PrayerModule { }