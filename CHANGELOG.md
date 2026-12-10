# Журнал изменений FlowEdu

Новые записи добавляются **сверху**. Формат одной записи:

```
## ГГГГ-ММ-ДД — краткое название
- Что сделано и зачем.
- Затронутые файлы/модули: `путь/к/файлу`, ...
- Миграция БД / новые переменные .env (если есть).
```

---

## 2026-12-10 — API не занимает PORT; Node 22 на Render
- На Render API падал с `EADDRINUSE :::10000`: без `API_PORT` он брал `PORT`, который уже занят Next.js. Теперь API `PORT` не использует: слушает `API_PORT`, иначе порт из `API_URL`, иначе 3001. На Render достаточно ничего не задавать или задать `API_URL`.
- `npm start`: `concurrently --kill-others-on-fail`, чтобы при падении одного процесса Render перезапускал сервис, а не держал его наполовину живым; `next start -H 0.0.0.0`.
- Node закреплён на 22 (`.node-version`, `engines: 22.x`): Render ставил Node 26, проверено всё на 22.
- В docker для api `PORT` заменён на `API_PORT`. `API_URL` добавлен в проверку env.
- Проверено: чистая установка с `NODE_ENV=production`, сборка и `npm start` только с `PORT=10000` (как на Render): web на 10000, API на 3001, `/api/health` и `/login` отвечают.
- Затронутые файлы: `api/src/main.ts`, `api/src/config/env.validation.ts`, `package.json`, `.node-version`, `docker/docker-compose.yml`, `docker/Dockerfile.api`, `.env.example`, `CLAUDE.md`.

## 2026-12-10 — concurrently в dependencies
- Render не запускал сервис: `concurrently: not found`. Без devDependencies (`NODE_ENV=production`) он не устанавливался, а `npm start` запускает через него web и api. Перенесён в `dependencies`; devDependencies в корне больше нет.
- Проверено: чистая установка с `NODE_ENV=production`, `npm run build` и `npm start`; `/api/health` и `/login` отвечают.
- Затронутые файлы: `package.json`, `package-lock.json`.

## 2026-12-10 — Сборка API без devDependencies
- Деплой на Render падал с `nest: not found`: при `NODE_ENV=production` npm не ставит devDependencies, а `nest build` нужен на этапе сборки. `@nestjs/cli`, `typescript` и `@types/*` перенесены в `dependencies` api, теперь сборка работает при любой Build Command.
- Проверено: чистая установка с `NODE_ENV=production` и `npm run build` проходят.
- Затронутые файлы: `api/package.json`, `package-lock.json`.

## 2026-12-10 — Готовность к деплою на Render
- Добавлен Blueprint `render.yaml`: один web-сервис, сборка `npm ci --include=dev && npm run build` (nest CLI лежит в devDependencies), старт `npm start`, health check `/api/health` (проверяет и Next.js, и API), список переменных окружения.
- API при старте применяет неприменённые миграции (`migrationsRun`), когда `synchronize` выключен (БД на Render, production). Деплой сам обновляет схему.
- Проверено локально: `npm run build` и `npm start` в режиме production с раздельными `PORT`/`API_PORT`; `/api/health`, страницы и Socket.IO через rewrite отвечают.
- Затронутые файлы: `render.yaml`, `api/src/app.module.ts`, `CLAUDE.md`.
- На Render обязательно задать `WEB_ORIGIN` (публичный URL сервиса): от него зависят CORS Socket.IO и ссылки в письмах. Для медиа нужен S3: диск Render временный.

## 2026-12-10 — Отдельный порт API для деплоя на Render
- API слушает `API_PORT`, если он задан, иначе `PORT`. На Render `PORT` достаётся Next.js, и API падал бы с конфликтом порта.
- Затронутые файлы: `api/src/main.ts`, `api/src/config/env.validation.ts`, `.env.example`, `CLAUDE.md`.
- Новая переменная .env (необязательная): `API_PORT`. На Render нужны `JWT_SECRET`, `DATABASE_URL`, `API_PORT=3001`, `API_URL=http://localhost:3001`.

## 2026-12-10 — API на ES-модулях, БД на Render, миграции TypeORM
- `api` переведён на ESM: `.js` в относительных импортах, `import.meta.dirname` вместо `__dirname`, `createRequire` для multer, `import express` в `main.ts`. `tsconfig.json`: `nodenext`, `strict`, `rootDir`.
- Новый `api/src/database/db-options.ts`: подключение по `DATABASE_URL` (с SSL) или по `DATABASE_HOST/...`; используется в `app.module.ts`, `data-source.ts`, `seed.ts`. Для удалённой БД `synchronize` выключен.
- Сгенерирована и применена к БД на Render миграция `api/src/database/migrations/1796899290157-InitialSchema.ts` (40 таблиц).
- Скрипты `api/package.json`: `dev`, `start`, `migration:generate|run|revert|show`, `seed`.
- Новые переменные .env (необязательные): `DATABASE_URL`, `DATABASE_SSL`, `DATABASE_SYNCHRONIZE`; `DATABASE_HOST/PORT/USER/PASSWORD/NAME` стали необязательными.

## 2026-12-09 — Документация для Claude
- Добавлены `CLAUDE.md` (обзор проекта, читается Claude автоматически) и этот журнал.

## 2026-12-08 — Кабинет студента и домашние задания
- Материалы классов и расписание учителя переехали из браузерного хранилища в БД.
- Попытки уроков, задания с проверкой учителем, словарь студента, дни активности (стрик), фото профиля и настройки.
- Миграции: `api/src/database/sql/2026-12-08-student-cabinet.sql`, `2026-12-08-homework.sql`.
- Бэкап перед миграцией: `backups/flowedu-20261208-premigration.dump`.

## 2026-12-07 — Ответы в чате, материалы/каталог/доски в БД
- Сообщение может цитировать сообщение, на которое отвечает (`replyTo`).
- Материалы, общий каталог и доски переехали из браузерного хранилища в БД.
- Миграции: `2026-12-07-chat-replies.sql`, `2026-12-07-materials-catalog-boards.sql`.

## 2026-12-04 — Действия с сообщениями, прочтения, Media Library
- Редактирование, удаление «для всех»/«для себя», очистка чата; отметки о прочтении.
- Медиатека: таблицы `media_assets`, `media_usages`.
- Миграции: `2026-12-04-chat-message-actions.sql`, `2026-12-04-chat-read-receipts.sql`, `2026-12-04-media-library.sql`.
