import { Routes } from '@angular/router';
import { AdminPage } from './admin-page';
import { AuthPage } from './auth-page';
import { ProfilePage } from './profile-page';
import { adminGuard, authGuard } from './session';

export const routes: Routes = [
  { path: 'login', component: AuthPage, title: 'Вход · FriendWish' },
  {
    path: 'register',
    component: AuthPage,
    data: { register: true },
    title: 'Регистрация · FriendWish',
  },
  {
    path: 'profile',
    component: ProfilePage,
    canActivate: [authGuard],
    title: 'Мой профиль · FriendWish',
  },
  {
    path: 'admin',
    component: AdminPage,
    canActivate: [adminGuard],
    title: 'Управление · FriendWish',
  },
  { path: '', pathMatch: 'full', redirectTo: 'profile' },
  { path: '**', redirectTo: 'profile' },
];
