# Журнал изменений FlowEdu

Новые записи добавляются **сверху**. Формат одной записи:

```
## ГГГГ-ММ-ДД — краткое название
- Что сделано и зачем.
- Затронутые файлы/модули: `путь/к/файлу`, ...
- Миграция БД / новые переменные .env (если есть).
```

---

## 2026-12-14 — Письма через Mailjet
- Новый драйвер почты `mailjet` (Send API v3.1 по HTTPS, бесплатно 6000 писем в месяц) — альтернатива Brevo на Render. Ключи `MAILJET_API_KEY` и `MAILJET_SECRET_KEY` (пара из Mailjet → Account settings → API keys). Без `MAIL_DRIVER` выбирается Brevo, если задан его ключ, иначе Mailjet, иначе SMTP, иначе лог; явно — `MAIL_DRIVER=mailjet`. `MAIL_FROM` должен быть подтверждённым отправителем в Mailjet.
- Ошибки Mailjet (неверные ключи, неподтверждённый отправитель) возвращают 503, а подробности пишутся в лог API.
- Затронутые файлы: `api/src/mail/mail.service.ts`, `api/src/config/env.validation.ts`, `.env.example`, `render.yaml`, `CLAUDE.md`.
- Проверено: `tsc` и сборка api; на собранном коде с подменённым `fetch` — запрос (адрес, Basic-авторизация, отправитель, тема, текст и HTML), ошибки 400 и 401. С настоящим аккаунтом Mailjet не проверялось. Новые переменные .env: `MAILJET_API_KEY`, `MAILJET_SECRET_KEY`.

## 2026-12-14 — Письма через Brevo; приглашение ученика с паролем
- Почему письма не доходили: на бесплатном Render исходящие SMTP-порты 25/465/587 закрыты, поэтому Gmail SMTP там не работает. Добавлен драйвер Brevo (HTTP API на порту 443, бесплатно 300 писем в день). `MAIL_DRIVER=brevo|smtp|log`; по умолчанию Brevo при `BREVO_API_KEY`, иначе SMTP при `MAIL_USER`/`MAIL_PASSWORD`, иначе лог. `MAIL_FROM` должен быть подтверждённым отправителем в Brevo.
- Ошибка отправки теперь возвращает 503 с понятным текстом, а причина (неверный ключ, неподтверждённый отправитель) пишется в лог API.
- Приглашение ученика (`InvitationService`): аккаунт, профиль и доступ создаются в одной транзакции вместе с отправкой письма. Если письмо не ушло, ничего не сохраняется, и учитель может просто повторить (раньше оставался аккаунт без письма, а повтор падал с «Email already registered»).
- Новое письмо-приглашение (HTML + текст, `mail/mail-template.ts`): от имени учителя, с email и паролем в выделенном блоке и кнопкой входа на `/login?as=student`. Письма сброса пароля переведены на тот же шаблон; уведомление «пароль изменён» больше не ломает уже выполненную смену пароля, если почта недоступна.
- Затронутые файлы: `api/src/mail/mail.service.ts`, `api/src/mail/mail-template.ts`, `api/src/auth/invitation.service.ts`, `api/src/auth/password-reset.service.ts`, `api/src/config/env.validation.ts`, `.env.example`, `render.yaml`, `CLAUDE.md`.
- Проверено: `tsc` и сборка api; на собранном коде шаблон (экранирование HTML) и драйверы Brevo (запрос и обработка ошибки 401 с подменённым `fetch`) и log; письмо просмотрено в браузере. С настоящим аккаунтом Brevo и БД приглашение не проверялось. Новые переменные .env: `MAIL_DRIVER`, `BREVO_API_KEY`.

## 2026-12-14 — Новая главная, вход по ролям, регистрация только для учителя
- Главная `/` (`components/landing/LandingPage.jsx`): шапка, главный экран с карточками ролей «I'm a teacher» / «I'm a student», блоки возможностей для учителя и ученика, «How it works», призыв к действию и подвал. Без выдуманных отзывов и цифр. Вошедший пользователь сразу уходит в свой кабинет. `/home` — второй адрес главной (редирект на `/`).
- Роли для входа описаны в `lib/roles.js` (`ENTRY_ROLES`, `homePathFor`): новую роль (например, руководителя школы) можно добавить на главную одной записью. Админа на главной нет, он входит через общую форму.
- Вход: одна форма для всех, `/login?as=teacher|student` меняет только заголовок и подсказку; роль берётся из аккаунта. Вошедших `/login` и `/register` отправляют в кабинет.
- Регистрация только для учителя: из формы убран выбор роли; API (`RegisterDto`, `AuthService.register`) создаёт только учителя, роль студента отклоняется с понятным сообщением. Студенты попадают в систему по приглашению учителя (`POST /auth/invite`), поэтому всегда к нему привязаны. Уже зарегистрированные сами студенты остаются.
- Проверки разделов: `teacher/` без входа ведёт на `/login?as=teacher` (раньше пускал), новый `admin/layout.jsx` пускает только админа, `student/` без входа ведёт на `/login?as=student`.
- На публичных страницах кнопки в цвете бренда (индиго); в приложении остались прежние.
- Затронутые файлы: `src/app/page.jsx`, `src/app/home/page.jsx`, `src/app/login/page.jsx`, `src/app/register/page.jsx`, `src/components/AuthForm.jsx`, `src/components/landing/*`, `src/lib/roles.js`, `src/app/(app)/teacher/layout.jsx`, `src/app/(app)/admin/layout.jsx`, `src/app/(app)/student/layout.jsx`, `src/app/globals.css`, `api/src/auth/dto/register.dto.ts`, `api/src/auth/auth.service.ts`.
- Проверено: `next build`, `tsc --noEmit` для api; в браузере (только Next, без API) главная на десктопе и телефоне, тёмная тема, `/home` → `/`, `/login?as=student`, `/register`, редиректы `/teacher/*`, `/admin/*`, `/student/*` на вход. Регистрация и вход с настоящим API не проверялись. Миграций нет.

## 2026-12-14 — Хранилище медиа в Cloudinary
- Новый драйвер `STORAGE_DRIVER=cloudinary` в `StorageService`: загрузка и удаление через подписанные запросы REST API Cloudinary (без SDK), выдача файла — редирект на `res.cloudinary.com`. Public id = ключ без расширения, картинки и видео — свои resource type. Раньше поддерживались только S3 и локальная папка, поэтому на Render без `S3_*` файлы лежали на временном диске и пропадали.
- Настройка: `CLOUDINARY_URL=cloudinary://<api_key>:<api_secret>@<cloud_name>` (или `CLOUDINARY_CLOUD_NAME`/`_API_KEY`/`_API_SECRET`). Без `STORAGE_DRIVER` Cloudinary выбирается сам, если нет `S3_BUCKET`. Бесплатный план: картинки до 10 МБ, видео до 100 МБ (`MEDIA_MAX_VIDEO_MB=100`).
- Файлы, которые уже пропали с диска Render, не вернуть; картинки из поиска восстанавливаются сами (см. запись от 2026-12-12).
- Затронутые файлы: `api/src/media/storage.service.ts`, `api/src/media/media.config.ts`, `api/src/config/env.validation.ts`, `.env.example`, `render.yaml`, `CLAUDE.md`, `README.md`.
- Проверено: `tsc --noEmit` для api; подпись совпадает с примером из документации Cloudinary. С реальным аккаунтом Cloudinary не проверялось. Новые переменные .env: `CLOUDINARY_URL` (и альтернативные `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`).

## 2026-12-12 — Карточка «Add material» нужного размера; картинки из поиска не пропадают
- My materials: карточка «Add material» всегда высотой с карточку материала (обложка 3:4 + текст), даже когда материалов нет. Сделано через container query units (`cqw`) у `.flow-material-create`.
- Пустые картинки в Media Library: при `STORAGE_DRIVER=local` (на Render, если не заданы `S3_*`) файлы лежат на временном диске и пропадают при деплое или перезапуске, а записи в БД остаются. Теперь `GET /media/:id/file` проверяет, есть ли файл (`StorageService.exists`), и для картинки из поиска (Openverse/Pexels) заново скачивает её у провайдера в тот же ключ (`MediaService.restoreFromSource`; параллельные запросы качают один раз). Загруженные вручную и AI-картинки так не восстановить, для них по-прежнему нужен S3.
- В Media Library вместо «битой» картинки показывается заглушка «Not available».
- Затронутые файлы: `src/app/globals.css`, `src/components/media/MediaLibraryPanel.jsx`, `api/src/media/media.service.ts`, `api/src/media/storage.service.ts`.
- Проверено: `tsc --noEmit` для api; высота карточек на статической странице с теми же стилями (одна «Add material» и рядом с материалом — одинаковые). Восстановление картинки вживую не проверялось. Миграций нет.

## 2026-12-11 — Ученик принадлежит только пригласившему учителю; чаты только «свои»
- Связь учитель–ученик = запись доступа (`entitlements`, создаётся при приглашении по email) или место в классе этого учителя. Новый `ChatService.linkedProfileIds`.
- Чаты: убран фолбэк `primaryTeacher`, который ученику без приглашения подсовывал чат с «первым учителем в системе». Ученик видит личные чаты только со своими учителями, учитель — только со своими учениками (плюс чаты своих классов и support с админом). Пустой список условий больше не может вернуть все чаты. Старые «чужие» личные чаты в БД скрыты и закрыты (`getAccessibleConversation` → 403), не удаляются.
- Классы: `GET /classes/students` возвращал всех учеников платформы — теперь только приглашённых этим учителем; `addMember` отказывает (403), если ученик не приглашён этим учителем.
- `/messages`: при открытии чат не выбирается автоматически; открывается только чат из ссылки `?c=<id>`.
- Затронутые файлы: `api/src/chat/chat.service.ts`, `api/src/calls/calls.service.ts`, `src/components/ChatView.jsx`.
- Проверено: `tsc --noEmit` для api. Вживую не проверялось (локальная БД не запущена). Миграций нет.

## 2026-12-10 — Убраны статичные (фейковые) данные
- Удалён `src/lib/demo-data.js` и все фолбэки на него: классы, чаты и сообщения Anna Koval / Mark Turner / Group "A2" больше не подставляются, когда в БД пусто или API недоступен. При ошибке загрузки показывается сообщение, а пустые списки показывают подсказку (`EmptyState`) с действием: «Create class», «Invite student», «Plan a lesson».
- `TeacherClassesView`, `CreateClassForm`, `ClassForm`, `ChatView`, `useChatSync`, `TeacherAssignmentsPanel`: убраны ветки `isDemoId`, localStorage-переопределения демо-классов и превью-звонки. `ConversationList` получил проп `emptyText`.
- Страница студентов (`StudentsView`) берёт данные из нового `GET /classes/roster` (`CallsService.listRoster`): студенты учителя (по доступу `entitlements` или членству в классах), их классы и текущий доступ (по урокам/дням, остаток, статус). Колонка «Next class» заменена на «Classes»; «Hide/Restore» — локальная настройка списка (`flowedu_hidden_students`), фейковая кнопка «Set active» удалена. Старый ключ `flowedu_students` очищается.
- Расписание: убраны фейковые классы в выборе класса; без классов форма урока предлагает создать класс.
- Дашборд учителя (`components/teacher/TeacherDashboard.jsx`) считается из реальных данных: уроки на сегодня и следующий урок из `GET /schedule` (новый хелпер `lessonsOnDay` в `lib/schedule.js`), студенты и классы из `GET /classes`. Карточка «Payouts» удалена.
- Тариф учителя: `/auth/me` возвращает `plan` (`status`, `trialEndsAt` из `teacher_profiles`), подпись строит `lib/plan.js`; используется в дашборде и профиле вместо «Trial · ends 30 Nov 2026».
- Удалены seed-скрипт `api/src/database/seed.ts` и команды `seed` / `seed:demo`, мёртвый `StudentClassesView.jsx` и неиспользуемый пример урока `GTA_SAMPLE_SECTIONS` из `lib/lesson-content.js`. README обновлён.
- Проверено: сборка; на пустой локальной БД страницы dashboard, classes, create-class, students, messages, schedule, materials, assignments, profile открываются без ошибок и показывают подсказки; после создания класса, студента и урока те же страницы показывают реальные данные.
- Новый endpoint: `GET /api/classes/roster` (учитель). Миграций нет.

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
