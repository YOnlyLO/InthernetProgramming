import { DatePipe } from '@angular/common';
import { Component, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom, from, mergeMap, toArray } from 'rxjs';
import { User, Wish } from './api';
import { PageState } from './page-state';
import { UserLabel } from './user-label';
import { WishCard } from './wish-card';

interface FeedEntry {
  friend: User;
  wish: Wish;
}

@Component({
  imports: [DatePipe, RouterLink, UserLabel, WishCard],
  templateUrl: './feed-page.html',
})
export class FeedPage extends PageState implements OnInit {
  protected readonly entries = signal<FeedEntry[] | null>(null);

  ngOnInit() {
    void this.load();
  }

  protected load() {
    return this.run(async () => {
      this.entries.set(null);
      const friends = await this.api.get<User[]>('friends');
      const lists = await firstValueFrom(
        from(friends).pipe(
          mergeMap(async (friend) => {
            try {
              const wishes = await this.api.get<Wish[]>('users/' + friend.id + '/wishes');
              return wishes.map((wish) => ({ friend, wish }));
            } catch {
              return null;
            }
          }, 6),
          toArray(),
        ),
      );
      const available = lists.filter((list) => list !== null);
      if (lists.length && !available.length) {
        throw new Error('Не удалось загрузить желания друзей. Попробуйте ещё раз.');
      }
      if (available.length < lists.length) {
        this.error.set('Не удалось загрузить желания некоторых друзей.');
      }
      this.entries.set(
        available
          .flat()
          .sort((a, b) => Date.parse(b.wish.createdAt) - Date.parse(a.wish.createdAt)),
      );
    });
  }
}
