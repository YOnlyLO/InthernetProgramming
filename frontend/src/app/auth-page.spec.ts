import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { Api } from './api';
import { AuthPage } from './auth-page';
import { Session } from './session';

describe('AuthPage', () => {
  const post = vi.fn();
  const start = vi.fn();
  let fixture: ComponentFixture<AuthPage>;
  let page: HTMLElement;

  beforeEach(() => {
    post.mockReset();
    start.mockReset();
    TestBed.configureTestingModule({
      imports: [AuthPage],
      providers: [
        provideRouter([]),
        { provide: Api, useValue: { post } },
        { provide: Session, useValue: { start } },
      ],
    });
  });

  async function render(register: boolean) {
    TestBed.inject(ActivatedRoute).snapshot.data = { register };
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(AuthPage);
    page = fixture.nativeElement;
    fixture.detectChanges();
    await fixture.whenStable();
    return navigate;
  }

  function fill(name: string, value: string) {
    const input = page.querySelector<HTMLInputElement>('input[name="' + name + '"]')!;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  async function submit() {
    page
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('prevents login with an invalid email', async () => {
    await render(false);
    fill('email', 'invalid');
    fill('password', 'password123');
    await submit();

    expect(post).not.toHaveBeenCalled();
    expect(page.querySelector('[role="alert"]')?.textContent).toContain('формат email');
  });

  it('starts the session and opens the feed after login', async () => {
    const navigate = await render(false);
    post.mockResolvedValue({ accessToken: 'access-token' });
    fill('email', 'user@example.test');
    fill('password', 'password123');
    await submit();

    expect(post).toHaveBeenCalledWith('auth/login', {
      email: 'user@example.test',
      password: 'password123',
    });
    expect(start).toHaveBeenCalledWith('access-token');
    expect(navigate).toHaveBeenCalledWith(['/feed']);
  });

  it('shows a server error on login', async () => {
    const navigate = await render(false);
    post.mockRejectedValue(new Error('Неверный пароль'));
    fill('email', 'user@example.test');
    fill('password', 'password123');
    await submit();

    expect(page.querySelector('[role="alert"]')?.textContent).toContain('Неверный пароль');
    expect(start).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  function fillRegistration(confirmation: string) {
    fill('name', 'Аня');
    fill('userName', 'anya');
    fill('email', 'user@example.test');
    fill('password', 'password123');
    fill('confirmPassword', confirmation);
  }

  it('prevents registration when passwords differ', async () => {
    await render(true);
    fillRegistration('another-password');
    await submit();

    expect(post).not.toHaveBeenCalled();
    expect(page.querySelector('[role="alert"]')?.textContent).toContain('Пароли не совпадают');
  });

  it('submits registration and sends the user to login', async () => {
    const navigate = await render(true);
    post.mockResolvedValue({});
    fillRegistration('password123');
    await submit();

    expect(post).toHaveBeenCalledWith('auth/register', {
      name: 'Аня',
      userName: 'anya',
      email: 'user@example.test',
      password: 'password123',
      confirmPassword: 'password123',
    });
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { registered: 1 } });
  });
});
