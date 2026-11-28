// src/app/features/auth/auth-routing.module.ts
import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { OtpVerification } from './components/otp-verification/otp-verification';
import { ForgotPassword } from './components/forgot-password/forgot-password';
import { Signin } from './components/signin/signin';
import { Signup } from './components/signup/signup';
import { AuthLayout } from './components/auth-layout/auth-layout';
import { EmailConfirmed } from './components/email-confirmed/email-confirmed';
import { ResetPassword } from './components/reset-password/reset-password';
import { AcceptInvite } from './components/accept-invite/accept-invite';

const NOINDEX = { seo: { index: false } };

const routes: Routes = [
  {
    path: '',
    component: AuthLayout,
    children: [
      { path: '', redirectTo: 'signin', pathMatch: 'full' },
      {
        path: 'signin',
        component: Signin,
        data: { seo: {
          title: 'Sign in to Churchmann | Church Management Software',
          description: 'Sign in to your Churchmann account to manage your church members, giving, attendance, events and communications.',
          index: true,
        } },
      },
      {
        path: 'signup',
        component: Signup,
        data: { seo: {
          title: 'Create a Free Church Account | Churchmann',
          description: 'Create your free Churchmann account in minutes. Manage members, tithes and offerings, attendance, SMS and more for your church.',
          index: true,
        } },
      },
      // { path: 'otp-verification', component: OtpVerification },
      { path: 'forgot-password', component: ForgotPassword, data: NOINDEX },
      { path: 'reset-password', component: ResetPassword, data: NOINDEX },
      { path: 'accept-invite', component: AcceptInvite, data: NOINDEX },
      {
        path: 'email-confirmed',
        component: EmailConfirmed,
        data: { title: 'Email Confirmed', seo: { index: false } },
      },
    ],
  },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class AuthRoutingModule {}
