import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { User } from './api';
import { webUrl } from './page-state';

@Component({
  selector: 'fw-user-label',
  imports: [RouterLink],
  template: `
    <a class="user-label" [routerLink]="['/users', user().id]">
      @if (webUrl(user().avatarUrl); as avatar) {
        <img class="avatar" [src]="avatar" alt="" loading="lazy" referrerpolicy="no-referrer" />
      } @else {
        <span class="avatar initials" aria-hidden="true">{{
          user().name.slice(0, 1).toUpperCase()
        }}</span>
      }
      <span
        ><strong>{{ user().name }}</strong
        ><small>@{{ user().userName }}</small></span
      >
    </a>
  `,
})
export class UserLabel {
  readonly user = input.required<User>();
  protected readonly webUrl = webUrl;
}
