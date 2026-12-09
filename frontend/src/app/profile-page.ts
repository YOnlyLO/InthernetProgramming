import { DatePipe } from '@angular/common';
import { Component, OnInit, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Profile, User } from './api';
import { PageState, webUrl } from './page-state';
import { UserLabel } from './user-label';

@Component({
  imports: [FormsModule, DatePipe, UserLabel],
  templateUrl: './profile-page.html',
})
export class ProfilePage extends PageState implements OnInit {
  protected readonly profile = signal<Profile | null>(null);
  protected readonly friends = signal<User[]>([]);
  protected readonly webUrl = webUrl;
  protected name = '';
  protected avatarUrl = '';
  protected currentPassword = '';
  protected newPassword = '';
  protected confirmNewPassword = '';

  ngOnInit() {
    void this.load();
  }

  protected load() {
    return this.run(async () => {
      const [profile, friends] = await Promise.all([
        this.api.get<Profile>('profile'),
        this.api.get<User[]>('friends'),
      ]);
      this.profile.set(profile);
      this.friends.set(friends);
      this.name = profile.name;
      this.avatarUrl = profile.avatarUrl ?? '';
    });
  }

  protected saveProfile(form: NgForm) {
    return this.run(async () => {
      const name = this.name.trim();
      const avatarUrl = this.avatarUrl.trim() || null;
      if (form.invalid || !name) throw new Error('Укажите имя длиной до 100 символов.');
      if (avatarUrl && !webUrl(avatarUrl))
        throw new Error('Введите ссылку на аватар с http:// или https://.');
      this.profile.set(await this.api.put<Profile>('profile', { name, avatarUrl }));
      this.notice.set('Профиль обновлён.');
    });
  }

  protected changePassword(form: NgForm) {
    return this.run(async () => {
      if (form.invalid)
        throw new Error('Заполните все поля. Новый пароль должен содержать от 8 до 128 символов.');
      if (this.newPassword !== this.confirmNewPassword)
        throw new Error('Новые пароли не совпадают.');
      await this.api.put('profile/password', {
        currentPassword: this.currentPassword,
        newPassword: this.newPassword,
        confirmNewPassword: this.confirmNewPassword,
      });
      this.currentPassword = this.newPassword = this.confirmNewPassword = '';
      this.notice.set('Пароль изменён.');
    });
  }
}
