# FriendWish — backend

REST API на ASP.NET Core (.NET 10) с хранением данных в PostgreSQL через EF Core. Аутентификация — JWT, документация — Swagger.

## Структура

| Проект                | Назначение                                                                            |
| --------------------- | ------------------------------------------------------------------------------------- |
| `FriendWish.Core`       | Доменные модели, правила валидации, сервисы с бизнес-логикой, интерфейсы репозиториев |
| `FriendWish.DataAccess` | EF Core: сущности, конфигурации, `DbContext`, репозитории, миграции                   |
| `FriendWish.Api`        | Контроллеры, DTO, JWT и хэширование паролей, обработка ошибок, Swagger                |
| `FriendWish.Tests`      | Модульные тесты, интеграционные проверки API и браузерные сценарии на xUnit           |

## Требования

- [.NET SDK 10](https://dotnet.microsoft.com/download/dotnet/10.0)
- PostgreSQL (проверено на версии 18)
- Инструмент миграций EF Core: `dotnet tool install --global dotnet-ef`

## Запуск

Команды выполняются из корня репозитория.

1. **Строка подключения.** По умолчанию в `appsettings.Development.json` указан пользователь `postgres` с паролем `postgres`.
   Если пароль другой, задайте строку подключения через user-secrets — так пароль не попадёт в репозиторий:

   ```bash
   dotnet user-secrets set "ConnectionStrings:FriendWish" "Host=localhost;Port=5432;Database=friendwish;Username=postgres;Password=<пароль>" --project backend/FriendWish.Api
   ```

2. **База данных.** Команда создаёт базу `friendwish`, если её нет, и применяет миграции:

   ```bash
   dotnet ef database update --project backend/FriendWish.DataAccess --startup-project backend/FriendWish.Api
   ```

3. **Запуск API:**

   ```bash
   dotnet run --project backend/FriendWish.Api
   ```

   API доступно на http://localhost:5137, Swagger — на http://localhost:5137/swagger.

## Работа через Swagger

1. Зарегистрируйтесь — `POST /api/auth/register`.
2. Войдите — `POST /api/auth/login` — и скопируйте `accessToken` из ответа.
3. Нажмите **Authorize** и вставьте токен (без слова `Bearer`). Методы с замком станут доступны.

Токен действует 60 минут. Роль записана в токене, поэтому после смены роли нужно войти заново.

## Хранилище аватаров

По умолчанию API сохраняет изображения в каталоге `FriendWish/Avatars` внутри локальных данных пользователя
процесса API. На Windows это обычно `%LOCALAPPDATA%/FriendWish/Avatars`, на Linux — `~/.local/share/FriendWish/Avatars`.
Чтобы переопределить путь, задайте `Avatars__Directory` или настройте его через user-secrets.

```powershell
dotnet user-secrets set "Avatars:Directory" "C:/FriendWishData/Avatars" --project backend/FriendWish.Api
```

Укажите абсолютный путь вне Git. API создаёт папку при первой загрузке, если у процесса есть права на запись.
При развёртывании используйте постоянный каталог и сохраняйте его вместе с БД при резервном копировании.
API формирует абсолютный `avatarUrl` из адреса запроса. При проксировании передавайте публичный хост и схему.

### Проверка аватаров через Swagger

1. Выполните вход и авторизацию в Swagger. В `POST /api/profile/avatar` нажмите **Try it out**, выберите JPEG,
   PNG или WebP в поле **file** и нажмите **Execute**. Swagger сформирует `multipart/form-data`.
   Лимит файла — 5 МиБ, ширина и высота — до 4096 пикселей.
2. Ожидается `200 OK` с профилем. Скопируйте `avatarUrl` и откройте его в браузере. Изображение доступно без токена.
   Проверьте, что `GET /api/profile` возвращает тот же URL.
3. Загрузите другое изображение. Новый URL возвращает новый аватар, прежний URL отвечает `404`.
4. Нажмите **Authorize → Logout** и повторите загрузку. Ожидается `401`.
   Авторизуйтесь снова, отправьте текстовый файл с расширением `.png` и проверьте `400`. Слишком большой
   файл отклоняется с `400` или `413`, в зависимости от размера запроса.

Профили с внешним `avatarUrl` продолжают возвращать исходную ссылку. Её можно менять через `PUT /api/profile`.

## Первый администратор

Регистрация всегда создаёт пользователя с ролью `User`. Первого администратора назначают в базе данных:

```sql
UPDATE users SET role = 'Admin' WHERE email = 'admin@example.com';
```

Дальше роли меняет администратор через `PUT /api/admin/users/{id}/role`.

## Настройки JWT

Секция `Jwt` в `appsettings.json`: издатель `Issuer`, получатель `Audience`, срок действия `ExpiresMinutes`.
Ключ подписи `Jwt:SecretKey` (не короче 32 символов) для разработки лежит в `appsettings.Development.json`.
В других окружениях его задают переменной окружения `Jwt__SecretKey`; без ключа приложение не запустится.

## Формат ошибок

Все ошибки возвращаются в формате [ProblemDetails](https://www.rfc-editor.org/rfc/rfc9457) с типом `application/problem+json`.
В поле `detail` — сообщение для пользователя на русском. У ошибок валидации запроса есть ещё поле `errors` с сообщениями по полям:

```json
{
  "type": "https://tools.ietf.org/html/rfc9110#section-15.5.1",
  "title": "Некорректный запрос",
  "status": 400,
  "detail": "Пароли не совпадают.",
  "errors": { "confirmPassword": ["Пароли не совпадают."] }
}
```

| Статус | Когда                                                                     |
| ------ | ------------------------------------------------------------------------- |
| 400    | Данные не прошли проверку                                                 |
| 401    | Нет токена, токен недействителен или неверные email и пароль при входе    |
| 403    | Нет прав: чужое желание, список не-друга, админ-метод, заблокированный вход |
| 404    | Запись не найдена                                                         |
| 409    | Конфликт: email или юзернейм заняты, заявка уже отправлена                |

## Тесты

Команды выполняются из корня репозитория в PowerShell. Наборы разделены по признаку `Category`.
Модульные тесты используют Moq и запускаются без PostgreSQL и браузера.

```powershell
dotnet test backend/FriendWish.Tests --filter Category=Unit
```

### Интеграционные тесты API

Запустите локальный PostgreSQL и укажите подключение для тестов. Роли нужны доступ к базе
`postgres` и право `CREATEDB`. Если локальное подключение уже сохранено в user-secrets API,
его можно передать в текущий процесс без вывода пароля.

```powershell
$env:FRIENDWISH_TEST_POSTGRES = (dotnet user-secrets list --project backend/FriendWish.Api |
    Select-String '^ConnectionStrings:FriendWish = ').Line -replace '^ConnectionStrings:FriendWish = ', ''
dotnet test backend/FriendWish.Tests --filter Category=Integration
```

Для отдельного тестового экземпляра задайте `FRIENDWISH_TEST_POSTGRES` вручную в формате
`Host=localhost;Port=5432;Username=...;Password=...`. Используйте только локальный тестовый сервер.
Имя базы из строки игнорируется. Каждый класс тестов создаёт свою БД `friendwish_test_<GUID>`,
применяет миграции EF Core, запускает API с отдельным ключом JWT и удаляет свою БД при завершении.
При принудительной остановке процесса временная БД может остаться на сервере.

### Браузерный сценарий администратора

Потребуются те же настройки PostgreSQL, Node.js 24 и npm. Подготовьте сборку Angular и Chromium.
После изменения frontend повторите сборку Angular.

```powershell
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build -- --configuration development
dotnet build backend/FriendWish.slnx
node backend/FriendWish.Tests/bin/Debug/net10.0/.playwright/package/cli.js install chromium --only-shell
dotnet test backend/FriendWish.Tests --no-build --filter Category=E2E
```

Тест сам запускает Kestrel на свободном локальном порту и отдаёт с него Angular и API.
Отдельно запускать API или `ng serve` не требуется. Два пользователя регистрируются через API.
Первый получает роль администратора в тестовой БД. В двух независимых сессиях Chromium проверяются
назначение роли, блокировка, отказ во входе, разблокировка и доступ нового администратора к панели.

Для следующего сценария используйте `IClassFixture<BrowserFixture>`. Откройте `/register` относительно
`api.Address` для регистрации через интерфейс. Второго пользователя можно создать через
`ApiFixture.RegisterAsync(api.Client(), "friend")`. Логин для входа будет `friend@example.test`,
пароль задаёт `ApiFixture.Password`. Внутри одного класса выбирайте уникальные имена для каждого теста.

### Общий прогон backend

После подготовки PostgreSQL, Angular и Chromium в той же сессии PowerShell выполните

```powershell
dotnet test backend/FriendWish.slnx
```

Этот запуск включает Unit, Integration и E2E. Тесты Angular на Vitest запускаются отдельно.
