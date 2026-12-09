import { inject, Injectable, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import type { Role } from './api';

const tokenKey = 'friendwish.token';

interface Identity {
  token: string;
  id: string;
  role: Role;
  expires: number;
}

function readToken(token: string | null): Identity | null {
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (
      typeof payload.sub !== 'string' ||
      (payload.role !== 'User' && payload.role !== 'Admin') ||
      typeof payload.exp !== 'number' ||
      payload.exp * 1000 <= Date.now()
    )
      return null;

    return { token, id: payload.sub, role: payload.role, expires: payload.exp * 1000 };
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class Session {
  private readonly identity = signal(readToken(localStorage.getItem(tokenKey)));
  readonly user = this.identity.asReadonly();

  current() {
    const identity = this.identity();
    return identity && identity.expires > Date.now() ? identity : null;
  }

  start(token: string) {
    const identity = readToken(token);
    if (!identity) throw new Error('Сервер вернул недействительный токен.');
    localStorage.setItem(tokenKey, token);
    this.identity.set(identity);
  }

  clear() {
    localStorage.removeItem(tokenKey);
    this.identity.set(null);
  }
}

export const authGuard: CanActivateFn = () =>
  !!inject(Session).current() || inject(Router).createUrlTree(['/login']);

export const adminGuard: CanActivateFn = () => {
  const identity = inject(Session).current();
  return (
    identity?.role === 'Admin' || inject(Router).createUrlTree([identity ? '/profile' : '/login'])
  );
};
