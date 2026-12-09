import { Component, inject } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PageState } from './page-state';
import { Session } from './session';

@Component({
  imports: [FormsModule, RouterLink],
  template: `
    <section class="panel auth-panel">
      <h1>{{ register ? 'Создать аккаунт' : 'Войти в FriendWish' }}</h1>
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
      @if (registered) {
        <p role="status">Аккаунт создан. Войдите с новым паролем.</p>
      }
      @if (expired) {
        <p role="status">Сессия истекла. Войдите снова.</p>
      }
      <form #form="ngForm" (ngSubmit)="submit(form)">
        @if (register) {
          <label
            >Имя <input name="name" [(ngModel)]="name" required maxlength="100" autocomplete="name"
          /></label>
          <label
            >Юзернейм
            <input
              name="userName"
              [(ngModel)]="userName"
              required
              pattern="[A-Za-z0-9_]{3,32}"
              autocomplete="username"
          /></label>
          <small>3–32 символа. Латинские буквы, цифры и подчёркивание.</small>
        }
        <label
          >Email
          <input
            type="email"
            name="email"
            [(ngModel)]="email"
            required
            email
            maxlength="254"
            autocomplete="email"
        /></label>
        <label
          >Пароль
          <input
            type="password"
            name="password"
            [(ngModel)]="password"
            required
            [minlength]="register ? 8 : 1"
            maxlength="128"
            [autocomplete]="register ? 'new-password' : 'current-password'"
        /></label>
        @if (register) {
          <label
            >Повторите пароль
            <input
              type="password"
              name="confirmPassword"
              [(ngModel)]="confirmPassword"
              required
              autocomplete="new-password"
          /></label>
          <small>Пароль должен содержать от 8 до 128 символов.</small>
        }
        <button type="submit" [disabled]="busy()">
          {{ busy() ? 'Подождите…' : register ? 'Зарегистрироваться' : 'Войти' }}
        </button>
      </form>
      <a [routerLink]="register ? '/login' : '/register'">
        {{ register ? 'Уже есть аккаунт? Войти' : 'Нет аккаунта? Зарегистрироваться' }}
      </a>
    </section>
  `,
})
export class AuthPage extends PageState {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  protected get register() {
    return this.route.snapshot.data['register'] === true;
  }
  protected get registered() {
    return this.route.snapshot.queryParamMap.has('registered');
  }
  protected get expired() {
    return this.route.snapshot.queryParamMap.has('expired');
  }
  protected name = '';
  protected userName = '';
  protected email = '';
  protected password = '';
  protected confirmPassword = '';

  protected submit(form: NgForm) {
    return this.run(async () => {
      if (form.invalid || (this.register && !this.name.trim())) {
        throw new Error('Проверьте обязательные поля, формат email и длину введённых данных.');
      }
      const email = this.email.trim();
      if (this.register) {
        if (this.password !== this.confirmPassword) throw new Error('Пароли не совпадают.');
        await this.api.post('auth/register', {
          name: this.name.trim(),
          userName: this.userName,
          email,
          password: this.password,
          confirmPassword: this.confirmPassword,
        });
        await this.router.navigate(['/login'], { queryParams: { registered: 1 } });
        return;
      }

      const response = await this.api.post<{ accessToken: string }>('auth/login', {
        email,
        password: this.password,
      });
      this.session.start(response.accessToken);
      await this.router.navigate(['/profile']);
    });
  }
}
