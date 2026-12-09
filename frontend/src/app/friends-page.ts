import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FriendRequests, User } from './api';
import { PageState } from './page-state';
import { UserLabel } from './user-label';

@Component({
  imports: [FormsModule, UserLabel],
  templateUrl: './friends-page.html',
})
export class FriendsPage extends PageState implements OnInit {
  protected readonly connections = signal<{ friends: User[]; requests: FriendRequests } | null>(
    null,
  );
  protected readonly results = signal<User[] | null>(null);

  ngOnInit() {
    void this.load();
  }

  private async refresh() {
    const [friends, requests] = await Promise.all([
      this.api.get<User[]>('friends'),
      this.api.get<FriendRequests>('friends/requests'),
    ]);
    this.connections.set({ friends, requests });
  }

  protected load() {
    return this.run(() => this.refresh());
  }

  protected search(value: string) {
    return this.run(async () => {
      this.results.set(null);
      const query = value.trim();
      if (!query) throw new Error('Введите имя или юзернейм.');
      this.results.set(await this.api.get<User[]>('users/search', { query }));
    });
  }

  protected relationship(id: string) {
    const connections = this.connections();
    if (connections?.friends.some((user) => user.id === id)) return 'В друзьях';
    if (connections?.requests.outgoing.some((request) => request.user.id === id))
      return 'Заявка отправлена';
    if (connections?.requests.incoming.some((request) => request.user.id === id))
      return 'Входящая заявка';
    return '';
  }

  protected invite(id: string) {
    return this.run(async () => {
      const result = await this.api.post<{ status: string }>('friends/requests/' + id);
      this.notice.set(
        result.status === 'Accepted' ? 'Пользователь добавлен в друзья.' : 'Заявка отправлена.',
      );
      await this.refresh();
    });
  }

  protected respond(id: string, action: 'accept' | 'decline') {
    return this.run(async () => {
      await this.api.post('friends/requests/' + id + '/' + action);
      this.notice.set(action === 'accept' ? 'Заявка принята.' : 'Заявка отклонена.');
      await this.refresh();
    });
  }

  protected remove(id: string) {
    return this.run(async () => {
      await this.api.delete('friends/' + id);
      this.notice.set('Пользователь удалён из друзей.');
      await this.refresh();
    });
  }
}
