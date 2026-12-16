import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Api, Wish } from './api';
import { WishesPage } from './wishes-page';

const wish: Wish = {
  id: 'wish-1',
  userId: 'user-1',
  title: 'Книга',
  createdAt: '2026-12-16T10:00:00Z',
  description: null,
  price: null,
  link: null,
  imageUrl: null,
};

describe('WishesPage', () => {
  const get = vi.fn();
  const post = vi.fn();
  const put = vi.fn();
  const remove = vi.fn();
  let fixture: ComponentFixture<WishesPage>;
  let page: HTMLElement;

  beforeEach(() => {
    for (const mock of [get, post, put, remove]) mock.mockReset();
    TestBed.configureTestingModule({
      imports: [WishesPage],
      providers: [{ provide: Api, useValue: { get, post, put, delete: remove } }],
    });
  });

  async function render(items: Wish[]) {
    get.mockResolvedValue(items);
    fixture = TestBed.createComponent(WishesPage);
    page = fixture.nativeElement;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function click(label: string) {
    const button = fixture.debugElement
      .queryAll(By.css('button'))
      .find(
        (candidate) => (candidate.nativeElement as HTMLButtonElement).textContent?.trim() === label,
      );
    expect(button).toBeDefined();
    button!.triggerEventHandler('click', new MouseEvent('click'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function save(title: string, price?: string) {
    const setInput = (name: string, value: string) => {
      const field = page.querySelector<HTMLInputElement>('input[name="' + name + '"]')!;
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    };
    setInput('title', title);
    if (price !== undefined) setInput('price', price);
    page
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function cards() {
    return [...page.querySelectorAll('fw-wish-card h2')].map((card) => card.textContent?.trim());
  }

  it('shows an empty state after loading no wishes', async () => {
    await render([]);
    expect(get).toHaveBeenCalledWith('wishes');
    expect(cards()).toEqual([]);
    expect(page.textContent).toContain('В списке пока нет желаний.');
  });

  it('displays the wishes returned by the API', async () => {
    await render([wish]);
    expect(cards()).toEqual(['Книга']);
  });

  it('rejects a blank title and a price with more than two decimals', async () => {
    await render([]);
    await click('Добавить желание');
    await save('  ');
    expect(page.querySelector('[role="alert"]')?.textContent).toContain('название');

    await save('Книга', '10.123');
    expect(page.querySelector('[role="alert"]')?.textContent).toContain('до двух знаков');
    expect(post).not.toHaveBeenCalled();
  });

  it('creates a wish and renders it in the list', async () => {
    await render([]);
    post.mockResolvedValue({ ...wish, price: 500.5 });
    await click('Добавить желание');
    await save(' Книга ', '500.50');

    expect(post).toHaveBeenCalledWith('wishes', {
      title: 'Книга',
      price: 500.5,
      description: null,
      link: null,
      imageUrl: null,
    });
    expect(cards()).toEqual(['Книга']);
  });

  it('edits the existing wish in place', async () => {
    await render([wish]);
    put.mockResolvedValue({ ...wish, title: 'Альбом' });
    await click('Изменить');
    expect(page.querySelector<HTMLInputElement>('input[name="title"]')?.value).toBe('Книга');
    await save('Альбом');

    expect(put).toHaveBeenCalledWith('wishes/wish-1', expect.objectContaining({ title: 'Альбом' }));
    expect(cards()).toEqual(['Альбом']);
  });

  it('deletes only after confirmation', async () => {
    await render([wish]);
    remove.mockResolvedValue(undefined);
    await click('Удалить');
    expect(remove).not.toHaveBeenCalled();
    await click('Отмена');
    expect(cards()).toEqual(['Книга']);
    await click('Удалить');
    await click('Да, удалить');

    expect(remove).toHaveBeenCalledWith('wishes/wish-1');
    expect(cards()).toEqual([]);
  });
});
