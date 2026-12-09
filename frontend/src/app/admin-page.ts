import { Component, inject, OnInit, signal } from '@angular/core';
import { AdminUser, Role } from './api';
import { PageState } from './page-state';
import { Session } from './session';

@Component({
  template: `
    <h1>Управление пользователями</h1>
    @if (busy()) {
      <p role="status">Подождите…</p>
    }
    @if (error()) {
      <p class="error" role="alert">{{ error() }}</p>
    }
    @if (notice()) {
      <p role="status">{{ notice() }}</p>
    }
    @if (users(); as list) {
      <div class="panel table-scroll" tabindex="0" role="region" aria-label="Учётные записи">
        <table>
          <thead>
            <tr>
              <th>Пользователь</th>
              <th>Email</th>
              <th>Роль</th>
              <th>Статус</th>
              <th>Действия</th>
            </tr>
          </thead>
          <tbody>
            @for (user of list; track user.id) {
              <tr>
                <td>
                  <strong>{{ user.name }}</strong
                  ><br /><small>@{{ user.userName }}</small
                  ><br /><small>{{ user.id }}</small>
                </td>
                <td>{{ user.email }}</td>
                <td>{{ user.role === 'Admin' ? 'Администратор' : 'Пользователь' }}</td>
                <td>{{ user.status === 'Blocked' ? 'Заблокирован' : 'Активен' }}</td>
                <td>
                  @if (user.id === session.user()?.id) {
                    <small>Ваш аккаунт</small>
                  } @else {
                    <div class="actions">
                      <button
                        type="button"
                        class="secondary"
                        [disabled]="busy()"
                        (click)="changeRole(user)"
                      >
                        {{
                          user.role === 'Admin'
                            ? 'Снять роль администратора'
                            : 'Назначить администратором'
                        }}
                      </button>
                      <button
                        type="button"
                        class="quiet"
                        [disabled]="busy()"
                        (click)="toggleStatus(user)"
                      >
                        {{ user.status === 'Blocked' ? 'Разблокировать' : 'Заблокировать' }}
                      </button>
                    </div>
                  }
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="5">Нет зарегистрированных пользователей.</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    } @else if (!busy()) {
      <button type="button" class="secondary" (click)="load()">Повторить загрузку</button>
    }
  `,
})
export class AdminPage extends PageState implements OnInit {
  protected readonly session = inject(Session);
  protected readonly users = signal<AdminUser[] | null>(null);

  ngOnInit() {
    void this.load();
  }

  protected load() {
    return this.run(async () => this.users.set(await this.api.get<AdminUser[]>('admin/users')));
  }

  private update(id: string, changes: Partial<AdminUser>) {
    this.users.update(
      (users) => users?.map((user) => (user.id === id ? { ...user, ...changes } : user)) ?? null,
    );
    this.notice.set('Учётная запись обновлена.');
  }

  protected changeRole(user: AdminUser) {
    return this.run(async () => {
      const role: Role = user.role === 'Admin' ? 'User' : 'Admin';
      await this.api.put('admin/users/' + user.id + '/role', { role });
      this.update(user.id, { role });
    });
  }

  protected toggleStatus(user: AdminUser) {
    return this.run(async () => {
      const blocked = user.status === 'Blocked';
      await this.api.put('admin/users/' + user.id + (blocked ? '/unblock' : '/block'));
      this.update(user.id, { status: blocked ? 'Active' : 'Blocked' });
    });
  }
}
