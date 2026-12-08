import { CurrencyPipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { Wish } from './api';
import { webUrl } from './page-state';

@Component({
  selector: 'fw-wish-card',
  imports: [CurrencyPipe],
  template: `
    <article class="panel wish-card">
      <ng-content select="[wish-header]" />
      @if (webUrl(wish().imageUrl); as image) {
        <img class="wish-image" [src]="image" alt="" loading="lazy" referrerpolicy="no-referrer" />
      }
      <h2>{{ wish().title }}</h2>
      @if (wish().description) {
        <p>{{ wish().description }}</p>
      }
      @if (wish().price !== null) {
        <p class="price">{{ wish().price | currency: 'RUB' : 'symbol' : '1.0-2' }}</p>
      }
      @if (webUrl(wish().link); as link) {
        <a [href]="link" target="_blank" rel="noopener noreferrer">Открыть товар</a>
      }
      <ng-content />
    </article>
  `,
})
export class WishCard {
  readonly wish = input.required<Wish>();
  protected readonly webUrl = webUrl;
}
