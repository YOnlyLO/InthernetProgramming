import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, firstValueFrom, throwError } from 'rxjs';
import { Session } from './session';

export interface User {
  id: string;
  name: string;
  userName: string;
  avatarUrl: string | null;
}

export type Role = 'User' | 'Admin';

export interface Profile extends User {
  email: string;
  role: Role;
  createdAt: string;
}

export interface AdminUser extends Omit<Profile, 'avatarUrl'> {
  status: 'Active' | 'Blocked';
}

export interface FriendRequest {
  id: string;
  user: User;
  requestedAt: string;
}

export interface FriendRequests {
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
}

export interface WishInput {
  title: string;
  description: string | null;
  price: number | null;
  link: string | null;
  imageUrl: string | null;
}

export interface Wish extends WishInput {
  id: string;
  userId: string;
  createdAt: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const apiInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/')) return next(request);

  const session = inject(Session);
  const router = inject(Router);
  const anonymous = request.url.startsWith('/api/auth/');
  const token = anonymous ? null : session.current()?.token;
  const authorized = token
    ? request.clone({ setHeaders: { Authorization: 'Bearer ' + token } })
    : request;

  return next(authorized).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401 && !anonymous && session.current()?.token === token) {
        session.clear();
        void router.navigate(['/login'], { queryParams: { expired: 1 } });
      }
      const fallback: Record<number, string> = {
        0: 'Не удалось подключиться к серверу. Проверьте, что API запущен.',
        401: anonymous ? 'Неверный email или пароль.' : 'Войдите снова.',
        403: 'Недостаточно прав для этого действия.',
        404: 'Запись не найдена.',
      };
      const detail = typeof error.error?.detail === 'string' ? error.error.detail : null;
      return throwError(
        () =>
          new ApiError(
            error.status,
            detail || fallback[error.status] || 'Не удалось выполнить запрос. Попробуйте ещё раз.',
          ),
      );
    }),
  );
};

@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);

  get<T>(path: string, params?: Record<string, string>) {
    return firstValueFrom(this.http.get<T>('/api/' + path, { params }));
  }

  post<T = void>(path: string, body: object | null = null) {
    return firstValueFrom(this.http.post<T>('/api/' + path, body));
  }

  put<T = void>(path: string, body: object | null = null) {
    return firstValueFrom(this.http.put<T>('/api/' + path, body));
  }

  delete(path: string) {
    return firstValueFrom(this.http.delete<void>('/api/' + path));
  }
}
