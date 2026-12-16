import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  Router,
  RouterStateSnapshot,
} from '@angular/router';
import { Role } from './api';
import { adminGuard, authGuard, Session } from './session';

const tokenKey = 'friendwish.token';

function token(role: Role, expiry = Math.floor(Date.now() / 1000) + 60) {
  const payload = btoa(JSON.stringify({ sub: 'user-1', role, exp: expiry }));
  return 'header.' + payload + '.signature';
}

describe('Session', () => {
  beforeEach(() => localStorage.removeItem(tokenKey));
  afterEach(() => localStorage.removeItem(tokenKey));

  it('stores the identity after login and removes it on logout', () => {
    const session = TestBed.inject(Session);
    const accessToken = token('User');

    session.start(accessToken);
    expect(localStorage.getItem(tokenKey)).toBe(accessToken);
    expect(session.current()).toMatchObject({ token: accessToken, id: 'user-1', role: 'User' });

    session.clear();
    expect(session.user()).toBeNull();
    expect(localStorage.getItem(tokenKey)).toBeNull();
  });

  it('restores a valid session from storage', () => {
    localStorage.setItem(tokenKey, token('Admin'));
    expect(TestBed.inject(Session).current()?.role).toBe('Admin');
  });

  it.each(['invalid', token('User', 1)])('ignores a malformed or expired stored token', (value) => {
    localStorage.setItem(tokenKey, value);
    expect(TestBed.inject(Session).current()).toBeNull();
  });

  it('rejects an invalid login token without saving it', () => {
    const session = TestBed.inject(Session);
    expect(() => session.start('invalid')).toThrow('Сервер вернул недействительный токен.');
    expect(localStorage.getItem(tokenKey)).toBeNull();
  });
});

describe('Route guards', () => {
  beforeEach(() => {
    localStorage.removeItem(tokenKey);
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  afterEach(() => localStorage.removeItem(tokenKey));

  function evaluate(guard: typeof authGuard) {
    return TestBed.runInInjectionContext(() =>
      guard(new ActivatedRouteSnapshot(), {} as RouterStateSnapshot),
    );
  }

  it('redirects guests to login from both protected routes', () => {
    const router = TestBed.inject(Router);
    expect(evaluate(authGuard)).toEqual(router.parseUrl('/login'));
    expect(evaluate(adminGuard)).toEqual(router.parseUrl('/login'));
  });

  it('allows a regular session and redirects it away from admin routes', () => {
    TestBed.inject(Session).start(token('User'));
    expect(evaluate(authGuard)).toBe(true);
    expect(evaluate(adminGuard)).toEqual(TestBed.inject(Router).parseUrl('/wishes'));
  });

  it('allows an administrator to open admin routes', () => {
    TestBed.inject(Session).start(token('Admin'));
    expect(evaluate(adminGuard)).toBe(true);
  });
});
