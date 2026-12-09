import { inject, signal } from '@angular/core';
import { Api } from './api';

export class PageState {
  protected readonly api = inject(Api);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  protected async run(task: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      await task();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Не удалось выполнить действие.');
    } finally {
      this.busy.set(false);
    }
  }
}

export function webUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}
