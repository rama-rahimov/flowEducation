# Журнал изменений FlowEdu

Новые записи добавляются **сверху**. Формат одной записи:

```
## ГГГГ-ММ-ДД — краткое название
- Что сделано и зачем.
- Затронутые файлы/модули: `путь/к/файлу`, ...
- Миграция БД / новые переменные .env (если есть).
```

---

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
