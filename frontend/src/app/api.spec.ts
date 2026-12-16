import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Api, apiInterceptor } from './api';
import { Session } from './session';

describe('Api and HTTP interceptor', () => {
  let api: Api;
  let http: HttpTestingController;
  let session: Session;
  let token: string;

  beforeEach(() => {
    localStorage.removeItem('friendwish.token');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    api = TestBed.inject(Api);
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(Session);
    token =
      'header.' +
      btoa(
        JSON.stringify({ sub: 'user-1', role: 'User', exp: Math.floor(Date.now() / 1000) + 60 }),
      ) +
      '.signature';
    session.start(token);
  });

  afterEach(() => {
    try {
      http.verify();
    } finally {
      session.clear();
    }
  });

  it('sends search parameters, attaches Bearer and returns the data', async () => {
    const result = api.get<string[]>('users/search', { query: 'Аня' });
    const request = http.expectOne({
      method: 'GET',
      url: '/api/users/search?query=%D0%90%D0%BD%D1%8F',
    });
    expect(request.request.headers.get('Authorization')).toBe('Bearer ' + token);
    request.flush(['user-2']);
    await expect(result).resolves.toEqual(['user-2']);
  });

  it('keeps auth requests anonymous and preserves the session on a failed login', async () => {
    const result = api.post('auth/login', {
      email: 'user@example.test',
      password: 'wrong-password',
    });
    const request = http.expectOne({ method: 'POST', url: '/api/auth/login' });
    expect(request.request.headers.has('Authorization')).toBe(false);
    expect(request.request.body).toEqual({
      email: 'user@example.test',
      password: 'wrong-password',
    });
    request.flush({ detail: 'Неверный пароль' }, { status: 401, statusText: 'Unauthorized' });
    await expect(result).rejects.toMatchObject({ status: 401, message: 'Неверный пароль' });
    expect(session.current()?.token).toBe(token);
  });

  it('clears the session and redirects on 401 for a protected request', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const result = api.get('profile');
    http.expectOne('/api/profile').flush(null, { status: 401, statusText: 'Unauthorized' });
    await expect(result).rejects.toMatchObject({ status: 401 });
    expect(session.current()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { expired: 1 } });
  });

  it('shows a forbidden response as an error without signing out', async () => {
    const result = api.get('admin/users');
    http.expectOne('/api/admin/users').flush(null, { status: 403, statusText: 'Forbidden' });
    await expect(result).rejects.toMatchObject({
      status: 403,
      message: 'Недостаточно прав для этого действия.',
    });
    expect(session.current()?.token).toBe(token);
  });

  it('sends an update body and handles a delete response with no body', async () => {
    const body = { title: 'Книга' };
    const update = api.put('wishes/wish-1', body);
    const request = http.expectOne({ method: 'PUT', url: '/api/wishes/wish-1' });
    expect(request.request.body).toEqual(body);
    request.flush(body);
    await expect(update).resolves.toEqual(body);

    const remove = api.delete('wishes/wish-1');
    http.expectOne({ method: 'DELETE', url: '/api/wishes/wish-1' }).flush(null);
    await remove;
  });
});
