# Звіт із практичної роботи КП 2.13

## Тема та мета

**Тема:** Cloudflare D1 та реалізація CRUD-операцій для TaskFlow.

**Мета:** створити реляційну базу даних D1, підключити її до Cloudflare Worker через binding `DB`, реалізувати CRUD для проєктів і завдань, забезпечити серверну валідацію та параметризовані SQL-запити, підключити окремий екран Vue та перевірити постійність даних.

## Реалізація

Робота виконана в наявному проєкті TaskFlow без переписування Pinia, IndexedDB, Kanban або PWA-функціональності. Додано окремий серверний шар Vue → REST API → Cloudflare D1.

### Структура змін

```text
taskflow-api/
  migrations/0001_initial.sql
  src/d1-api.js
  src/index.js
  wrangler.jsonc

my-app/src/
  pages/ServerDataPage.vue
  services/d1-client.js
  routes.js
  pages/HomePage.vue

wrangler.jsonc
.env.example

docs/report-kp-2-13.md
```

## Cloudflare D1

Створено хмарну базу `taskflow-db` у Cloudflare. Для локальної та remote-перевірки використано database_id:

`5bff9600-876d-4d91-baca-9e20441c5033`

У конфігурації налаштовано binding `DB`. Worker звертається до бази через `env.DB`, а локальна розробка не використовує `remote: true`.

### Таблиця projects

- `id TEXT PRIMARY KEY NOT NULL` — UUID, створюється сервером;
- `name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 100)`;
- `description TEXT NOT NULL DEFAULT ''`;
- `createdAt`, `updatedAt` — UTC ISO 8601.

### Таблиця tasks

- `id TEXT PRIMARY KEY NOT NULL`;
- `title TEXT NOT NULL` з перевіркою довжини від 1 до 150;
- `description TEXT NOT NULL DEFAULT ''`;
- `status TEXT NOT NULL DEFAULT 'todo'` з значеннями `todo`, `in_progress`, `done`;
- `priority TEXT NOT NULL DEFAULT 'medium'` з значеннями `low`, `medium`, `high`;
- `projectId TEXT REFERENCES projects(id) ON DELETE SET NULL`;
- створені індекси `idx_tasks_project` і `idx_tasks_status`.

При видаленні проєкту завдання залишаються, а поле `projectId` змінюється на `NULL`.

## REST API

| Метод | Маршрут | Результат |
| --- | --- | --- |
| GET | `/api/health` | Перевірка підключення до D1 |
| GET | `/api/projects` | Список проєктів |
| GET | `/api/projects/:id` | Один проєкт |
| POST | `/api/projects` | Створення проєкту, HTTP 201 |
| PUT | `/api/projects/:id` | Повне оновлення проєкту |
| DELETE | `/api/projects/:id` | Видалення проєкту, HTTP 204 |
| GET | `/api/tasks` | Список завдань, фільтрація й пошук |
| GET | `/api/tasks/:id` | Одне завдання |
| POST | `/api/tasks` | Створення завдання, HTTP 201 |
| PUT | `/api/tasks/:id` | Повне оновлення завдання |
| DELETE | `/api/tasks/:id` | Видалення завдання, HTTP 204 |
| GET | `/api/statistics` | Статистика завдань за статусами |

Допоміжні параметри `/api/tasks`: `status`, `q`, `limit`, `offset`. Всі значення передаються параметризованим SQL через `bind()`, назви таблиць обмежені allowlist.

## Frontend

Для frontend створено [ServerDataPage.vue](../my-app/src/pages/ServerDataPage.vue), у якому доступні:

- перегляд і оновлення проєктів і завдань;
- створення і редагування записів;
- видалення записів із підтвердженням;
- вибір проєкту або значення «Без проєкту»;
- стан завантаження та відображення помилок API.

Маршрут `/server-data/` додано до існуючого масиву маршрутизації. У Navbar головної сторінки додано посилання «Серверні дані». Існуючий локальний Pinia/IndexedDB Store не замінювався даними D1.

У production клієнт використовує same-origin API. Для локальної розробки адреса за замовчуванням — `http://localhost:8787`.

## Фактичні перевірки

| № | Дія | Фактичний результат | Висновок |
| --- | --- | --- | --- |
| 1 | GET `/api/health` локально | 200, `database: connected` | Пройдено |
| 2 | POST `/api/projects` | 201, створено UUID проєкту | Пройдено |
| 3 | POST `/api/tasks` із projectId | 201, завдання прив’язане до проєкту | Пройдено |
| 4 | PUT `/api/tasks/:id`, status `done` | 200, статус змінено на `done` | Пройдено |
| 5 | Перезапуск Worker і GET `/api/tasks` | Запис залишився з тим самим UUID | Пройдено |
| 6 | SQL-перевірка tasks | API і SQL показали той самий запис | Пройдено |
| 7 | POST завдання зі status `invalid` | 400, `Invalid status` | Пройдено |
| 8 | Видалення проєкту | 204, завдання залишилося | Пройдено |
| 9 | GET завдання після видалення проєкту | 200, `projectId: null` | Пройдено |
| 10 | Видалення завдання | 204 | Пройдено |
| 11 | Наступний GET видаленого завдання | 404 | Пройдено |
| 12 | Remote D1 міграція | Міграція `0001_initial.sql` застосована до remote D1 | Пройдено |
| 13 | Cloudflare `/api/health` | 200, `database: connected` | Пройдено |
| 14 | Cloudflare головна сторінка | HTTP 200 | Пройдено |
| 15 | `npm run build` | Production-збірка успішна | Пройдено |

## Додаткові завдання

1. Фільтрація `/api/tasks?status=done` із перевіркою дозволених статусів і SQL WHERE.
2. Пошук `/api/tasks?q=...` із параметризованим LIKE за назвою та описом.
3. Пагінація `limit` і `offset` із перевіркою меж.
4. Маршрут `/api/statistics` із GROUP BY status.

## Публікація

Проєкт `2-3` задеплоєно у Cloudflare під адресою:

https://2-3.syehor843.workers.dev

GitHub:

https://github.com/Sav3gor/-2.3

На момент практичної роботи API свідомо публікується без авторизації відповідно до меж завдання. Перед наступною практичною роботою необхідно додати реєстрацію та авторизацію.

## Висновок

Реалізовано серверне постійне зберігання TaskFlow у Cloudflare D1. CRUD для проєктів і завдань перевірено локально, remote міграція застосована, frontend build успішний, а production endpoint `/api/health` підтверджує підключення до D1. Поточні локальні Pinia/IndexedDB дані не синхронізовані з D1 і не змінювалися цією практичною.
