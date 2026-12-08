# FriendWish — frontend

Клиентское приложение на Angular. Для входа и работы со списками желаний нужен запущенный REST API и PostgreSQL. [Настройка и запуск backend](../backend/README.md).

## Требования

- Node.js 24 от 24.15, Node.js 22 от 22.22.3 или Node.js 26 и новее.
- npm из комплекта Node.js.
- .NET SDK 10, PostgreSQL и dotnet-ef для API.

## Локальный запуск

Клонируйте репозиторий и перейдите в его корень.

```bash
git clone https://github.com/YOnlyLO/InthernetProgramming.git
cd InthernetProgramming
```

Запустите PostgreSQL и настройте строку подключения по инструкции backend. Затем из корня репозитория примените миграции и запустите API.

```bash
dotnet ef database update --project backend/FriendWish.DataAccess --startup-project backend/FriendWish.Api
dotnet run --project backend/FriendWish.Api --launch-profile http
```

В другом терминале из корня репозитория запустите Angular.

```bash
cd frontend
npm ci
npm start -- --host 127.0.0.1
```

Откройте [http://127.0.0.1:4200](http://127.0.0.1:4200). Angular проксирует запросы `/api/*` на `http://127.0.0.1:5137`. Если API слушает другой порт, измените `target` в `proxy.conf.json` и перезапустите Angular. Для развёртывания настройте раздачу клиентской сборки и проксирование `/api` на одном домене. Маршруты Angular должны возвращать `index.html`.

После регистрации войдите с email и паролем. Профиль принимает URL аватара. Для проверки панели управления назначьте первого администратора по инструкции backend и войдите в его аккаунт заново.

## Сборка и тесты

В каталоге `frontend` выполните следующие команды.

```bash
npm run build
npm test -- --watch=false
```

Сборка сохраняется в `dist/friendwish/browser`.
