import { Component, OnInit, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Wish, WishInput } from './api';
import { PageState, webUrl } from './page-state';
import { WishCard } from './wish-card';

const emptyWish = (): WishInput => ({
  title: '',
  description: null,
  price: null,
  link: null,
  imageUrl: null,
});

@Component({
  imports: [FormsModule, WishCard],
  templateUrl: './wishes-page.html',
})
export class WishesPage extends PageState implements OnInit {
  protected readonly wishes = signal<Wish[] | null>(null);
  protected draft: WishInput | null = null;
  protected editingId: string | null = null;
  protected deletingId: string | null = null;

  ngOnInit() {
    void this.load();
  }

  protected load() {
    return this.run(async () => this.wishes.set(await this.api.get<Wish[]>('wishes')));
  }

  protected edit(wish?: Wish) {
    this.deletingId = null;
    this.editingId = wish?.id ?? null;
    this.draft = wish ? { ...wish } : emptyWish();
    this.error.set('');
    this.notice.set('');
  }

  protected save(form: NgForm, draft: WishInput) {
    return this.run(async () => {
      const title = draft.title.trim();
      if (form.invalid || !title) throw new Error('Проверьте название, длину полей и цену.');
      const { price } = draft;
      if (price !== null && (!Number.isFinite(price) || !/^\d+(\.\d{1,2})?$/.test(String(price)))) {
        throw new Error('Укажите неотрицательную цену с точностью до двух знаков.');
      }
      const link = draft.link?.trim() || null;
      const imageUrl = draft.imageUrl?.trim() || null;
      if ((link && !webUrl(link)) || (imageUrl && !webUrl(imageUrl))) {
        throw new Error('Ссылки на товар и изображение должны начинаться с http:// или https://.');
      }
      const body: WishInput = {
        title,
        description: draft.description?.trim() || null,
        price,
        link,
        imageUrl,
      };
      const id = this.editingId;
      const saved = id
        ? await this.api.put<Wish>('wishes/' + id, body)
        : await this.api.post<Wish>('wishes', body);
      this.wishes.update((items) =>
        id
          ? (items ?? []).map((item) => (item.id === id ? saved : item))
          : [saved, ...(items ?? [])],
      );
      this.draft = null;
      this.notice.set(id ? 'Желание сохранено.' : 'Желание добавлено.');
    });
  }

  protected remove(id: string) {
    return this.run(async () => {
      await this.api.delete('wishes/' + id);
      this.wishes.update((items) => (items ?? []).filter((item) => item.id !== id));
      this.deletingId = null;
      if (this.editingId === id) this.draft = null;
      this.notice.set('Желание удалено.');
    });
  }
}
