import { Routes } from '@angular/router';
import { AdminPage } from './admin-page';
import { AuthPage } from './auth-page';
import { FriendPage } from './friend-page';
import { FriendsPage } from './friends-page';
import { ProfilePage } from './profile-page';
import { adminGuard, authGuard } from './session';
import { WishesPage } from './wishes-page';

export const routes: Routes = [
  { path: 'login', component: AuthPage, title: 'Вход · FriendWish' },
  {
    path: 'register',
    component: AuthPage,
    data: { register: true },
    title: 'Регистрация · FriendWish',
  },
  {
    path: 'wishes',
    component: WishesPage,
    canActivate: [authGuard],
    title: 'Мои желания · FriendWish',
  },
  {
    path: 'friends',
    component: FriendsPage,
    canActivate: [authGuard],
    title: 'Друзья · FriendWish',
  },
  {
    path: 'users/:id',
    component: FriendPage,
    canActivate: [authGuard],
    title: 'Профиль друга · FriendWish',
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
  { path: '', pathMatch: 'full', redirectTo: 'wishes' },
  { path: '**', redirectTo: 'wishes' },
];
