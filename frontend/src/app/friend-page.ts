import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiError, User, Wish } from './api';
import { PageState, webUrl } from './page-state';
import { WishCard } from './wish-card';

@Component({
  imports: [RouterLink, WishCard],
  template: `
    <a class="back-link" routerLink="/friends">← К друзьям</a>
    @if (busy()) {
      <p role="status">Подождите…</p>
    }
    @if (error()) {
      <p class="error" role="alert">{{ error() }}</p>
    }
    @if (user(); as profile) {
      <section class="panel public-profile">
        @if (webUrl(profile.avatarUrl); as avatar) {
          <img class="avatar large" [src]="avatar" alt="" referrerpolicy="no-referrer" />
        } @else {
          <span class="avatar large initials" aria-hidden="true">{{
            profile.name.slice(0, 1).toUpperCase()
          }}</span>
        }
        <h1>{{ profile.name }}</h1>
        <p>@{{ profile.userName }}</p>
        @if (!wishes() && !restricted()) {
          <button type="button" [disabled]="busy()" (click)="loadWishes(profile.id)">
            Посмотреть список желаний
          </button>
        }
        @if (restricted()) {
          <p>Список желаний доступен друзьям пользователя.</p>
        }
      </section>
    } @else if (!busy()) {
      <button type="button" class="secondary" (click)="load()">Повторить загрузку</button>
    }
    @if (wishes(); as items) {
      <h2>Список желаний</h2>
      <div class="card-grid">
        @for (wish of items; track wish.id) {
          <fw-wish-card [wish]="wish" />
        } @empty {
          <p>В списке пока нет желаний.</p>
        }
      </div>
    }
  `,
})
export class FriendPage extends PageState implements OnInit {
  private readonly route = inject(ActivatedRoute);
  protected readonly webUrl = webUrl;
  protected readonly user = signal<User | null>(null);
  protected readonly wishes = signal<Wish[] | null>(null);
  protected readonly restricted = signal(false);

  ngOnInit() {
    void this.load();
  }

  protected load() {
    return this.run(async () => {
      const id = this.route.snapshot.paramMap.get('id')!;
      this.user.set(await this.api.get<User>('users/' + encodeURIComponent(id)));
    });
  }

  protected loadWishes(id: string) {
    return this.run(async () => {
      try {
        this.wishes.set(await this.api.get<Wish[]>('users/' + id + '/wishes'));
      } catch (error) {
        if (error instanceof ApiError && error.status === 403) {
          this.restricted.set(true);
          return;
        }
        throw error;
      }
    });
  }
}
