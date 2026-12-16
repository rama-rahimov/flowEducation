# FlowEdu — памятка для Claude

Этот файл Claude Code читает автоматически в начале каждой сессии.
Здесь кратко описан проект, чтобы не перечитывать весь код. Журнал изменений ведётся в [CHANGELOG.md](CHANGELOG.md).

## Правила работы
- Сначала прочитай этот файл и последние записи в `CHANGELOG.md`, и только потом открывай код, который нужен для задачи. Весь проект не перечитывай.
- После каждого изменения в коде добавь запись **в начало** `CHANGELOG.md` (формат описан там).
- Если меняется архитектура, модули, роли, команды или переменные окружения, обнови и этот файл.
- Пользователь пишет на русском или азербайджанском, отвечай на том же языке.

## Что это
FlowEdu — платформа для изучения языков. Учитель управляет классами, материалами, расписанием и домашними заданиями. Ученик проходит уроки, учит слова и сдаёт задания. Админ ведёт каталог материалов.

## Стек и структура
- `src/` — фронтенд на Next.js 16 и React 19, JavaScript, Bootstrap 5, FontAwesome. Алиас `@/` указывает на `src/`.
- `api/` — бэкенд на NestJS 12, TypeORM и PostgreSQL, TypeScript. Подключён как npm workspace. Собирается как **ES-модули** (`"type": "module"`, `module: nodenext`): относительные импорты пишутся с расширением `.js`, вместо `__dirname`/`require` — `import.meta.dirname`/`createRequire`.
- `docker/` — compose-стек `flowedu`: postgres на хост-порту **5433**, api на 3001, web на 3000.
- Подключение к БД собирается в `api/src/database/db-options.ts`: если задан `DATABASE_URL` (БД на Render), используется он с SSL; иначе `DATABASE_HOST/PORT/...`. `synchronize` включён только для локальной БД вне production.
- `api/src/database/migrations/` — миграции TypeORM (первая, `InitialSchema`, создаёт всю схему). CLI работает через `api/src/database/data-source.ts`.
- `api/src/database/sql/` — старые ручные SQL-миграции (история, для новой БД не нужны).
- `backups/` — дампы БД.

## Команды
- `npm run dev` — запускает web и api вместе.
- `npm run docker:up`, `docker:down`, `docker:logs`; `docker:db` поднимает только Postgres.
- `npm run migration:generate --workspace api -- src/database/migrations/<Имя>` — сгенерировать миграцию по изменениям сущностей; `migration:run`, `migration:revert`, `migration:show` — применить/откатить/посмотреть (БД из `.env`).
- `npm run student:create --workspace api -- --teacher <email> --email <email> --name <имя> --password <пароль>` — создать активного ученика учителя без письма-приглашения (БД из `.env` или `DATABASE_URL`).
- `npm run admin:create --workspace api -- --email <email> --name <имя> --password <пароль>` — создать администратора (повторный запуск обновляет пароль и имя; БД из `.env` или `DATABASE_URL`).
- `npm run build` — собирает api и затем Next.js.
- Переменные окружения лежат в корневом `.env` (шаблон — `.env.example`). Их проверяет `api/src/config/env.validation.ts`; обязательна только `JWT_SECRET`.
- Деплой на Render описан в `render.yaml` (Blueprint): сборка `npm ci --include=dev && npm run build`, один сервис запускает `npm start` (web + api), health check `/api/health`. Без `synchronize` API при старте сам применяет новые миграции (`migrationsRun`). `WEB_ORIGIN` = публичный URL сервиса; медиа — только через S3 или Cloudinary (`CLOUDINARY_URL`; диск Render временный). Render задаёт `PORT` для Next.js; API `PORT` не использует и слушает `API_PORT`, иначе порт из `API_URL`, иначе 3001. `npm start` (concurrently `--kill-others-on-fail`) гасит оба процесса, если один упал. Node закреплён на 22 (`.node-version`, `engines`). Переменные задаются в Environment сервиса: `.env` в git не попадает.

## Как устроены запросы
- Браузер не обращается к API напрямую. Он ходит в Next.js `/api/*` → [src/app/api/[...slug]/route.js](src/app/api/[...slug]/route.js), который проксирует запрос в `API_URL/api/*`.
- Сессия — две httpOnly cookie: `flowedu_token` (access JWT, 15 минут, с `sid` сессии) и `flowedu_refresh` (refresh, 30 дней, ротация при каждом обновлении, в БД — только хеш в `user_sessions`). Прокси подставляет access-токен в `Authorization: Bearer`. `src/proxy.js` (Next 16 Proxy) перед каждым запросом обновляет истёкший access-токен через `/auth/refresh` и кладёт свежие cookie и в ответ, и в сам запрос; `client-api` после 401 один раз зовёт `/api/auth/refresh`. Cookie-утилиты — `src/lib/session.js`.
- Логин, логаут, logout-all, refresh и регистрация выполняются отдельными route-обработчиками в `src/app/api/auth/*`, они же ставят и чистят cookie. Генеральный прокси передаёт в API `X-Forwarded-For` и `User-Agent` (лимиты частоты, список устройств).
- Для медиа есть потоковый прокси `src/app/api/media/[...path]/route.js`: он пропускает multipart, range-запросы и редиректы.
- Серверные компоненты получают пользователя через `getCurrentUser()` из `src/lib/auth.js`. Клиентские запросы делаются через `src/lib/client-api.js`.
- Realtime работает на Socket.IO: `api/src/chat/chat.gateway.ts` авторизует по той же cookie, каждый пользователь попадает в свою комнату, Next делает rewrite `/socket.io`. Клиенты только слушают события, а все изменения идут через REST.

## Роли
В `users.role` хранится число: `1` — студент, `2` — учитель, `3` — админ (константы и кабинет по роли — `src/lib/roles.js`). Сам регистрируется только учитель; студента создаёт учитель приглашением (`POST /auth/invite`): аккаунт сразу создаётся со статусом `pending_activation` без пароля, ученик получает ссылку `/activate?token=…` (24 часа, одноразовая) и сам задаёт пароль. `users.status`: `pending_activation | active | blocked`; есть `activatedAt`, `firstLoginAt`, `lastLoginAt`. Админ через сайт не создаётся — только скриптом `admin:create` (или напрямую в БД). Главная `/` (`/home` — алиас) даёт выбрать роль, вход — одна форма для всех (`/login?as=...` меняет только текст). На бэкенде доступ проверяют `JwtAuthGuard`, `RolesGuard` и `@Roles(...)`. На фронте layout-ы `teacher/`, `student/` и `admin/` перенаправляют на вход или в кабинет по роли.

Ученик принадлежит учителю, который его пригласил (запись в `entitlements`), и учителям классов, где он состоит. Личные чаты, список учеников для класса и добавление в класс работают только внутри этой связи.

## Модули бэкенда (`api/src/`)
| Модуль | Маршруты | Суть |
|---|---|---|
| `auth` | `/auth/*`, `/admin/users/*` | регистрация, логин, refresh (ротация, отзыв семьи при повторном использовании), logout / logout-all / sessions, `me` (для учителя с `plan`), приглашение и активация студента (`activation.service.ts`, повторная отправка не чаще раза в минуту), сброс пароля (1 час); админ: статистика учеников, блокировка. Лимиты частоты — `RateLimitGuard` (в памяти) |
| `chat` | `/conversations/*` | личные, групповые и support-чаты; редактирование в течение 5 минут, удаление «для всех» и «для себя», очистка, прочтения, ответы |
| `calls` | `/classes/*`, `/calls/*` | CRUD классов и участников (в `individual`-классе — не больше одного ученика), `GET /classes/roster` (студенты учителя с доступом и классами), `GET /classes/:id/presence` (кто из учеников сейчас онлайн), звонки; LiveKit выключен через `LIVEKIT_ENABLED` |
| `materials` | `/materials`, `/admin/materials`, `/boards` | материалы учителя, каталог админа, доски |
| `media` | `/media/*` | загрузка в S3, Cloudinary или локальную папку (`STORAGE_DRIVER`), поиск Openverse/Pexels, генерация через OpenAI, YouTube, Media Library, учёт использований |
| `student` | `/student/*`, `/schedule`, `/classes/:id/materials`, `/assignments` | кабинет студента: уроки, попытки, задания, слова (SRS), стрик; расписание учителя (jsonb в `teacher_schedules`; уроки меняются только через `/schedule/lessons*` с проверками прошлого времени, владения классом и конфликтов, `PUT /schedule` — рабочие часы); ДЗ и их проверка |
| `mail` | — | Brevo или Mailjet (HTTP API, нужен на Render: SMTP-порты там закрыты) или SMTP (Gmail), выбор — `MAIL_DRIVER`; без ключей письма только пишутся в лог. Общий шаблон — `mail-template.ts` |
| `health` | `/health` | — |

Сущности лежат в `api/src/database/entities/`, все зарегистрированы в `database.module.ts`.

## Фронтенд (`src/`)
- `app/(app)/teacher/*` — dashboard, classes, students, schedule, materials (lessons, catalog, boards), assignments и review.
- `app/(app)/student/*` — dashboard, classes, lessons, words, assignments, schedule, settings.
- `app/(app)/admin/*` — рабочий раздел только `catalog`, остальные пока заглушки. Несуществующие пути ловит `[...slug]`.
- `components/` — крупные компоненты: `LessonPlayer`, `MessageThread`, `ScheduleView`, `BoardEditor`, `LessonBuilder`, а также папки `material-builder/`, `student/`, `teacher/`, `media/`, `materials/`, `admin/`.
- `lib/` — утилиты и логика контента (`lesson-content.js`, `homework.js`, `schedule.js` и др.).
- Языки интерфейса `az | ru | en`: cookie `flowedu_lang` + `preferences.language`; без выбора — Accept-Language, иначе `en`. Строки — в `lib/i18n/messages/{en,ru,az}.js` (базовые) и словарях по областям `messages/{common,student,teacher,schedule,materials}.js` в формате `{ ключ: [en, ru, az] }`; недостающий перевод берётся из `en`. Множественное число — `ключ.one/few/many/other` + `t(key, { count })`. Клиент: `const { t } = useI18n()` (`components/I18nProvider.jsx`), сервер: `const t = await getT()` (`lib/i18n/server.js`), вне React — `defaultT` (английский). Хелперы в `lib/` принимают `t` последним аргументом; константы с подписями хранят ключи (`t(item.label)`). Переведён весь интерфейс; ошибки API и контент уроков по умолчанию — на английском. Новые тексты сразу писать через `t()` во всех трёх языках.
- Уведомления: `lib/notify.js` + service worker `public/sw.js`, манифест `app/manifest.js`; звук — `lib/chime.js` (общий AudioContext, разблокируется первым жестом).
- Часовые пояса — любые IANA (`lib/timezones.js`, на API `IsTimeZone` в `auth/timezones.ts`).
- Стили: `app/globals.css` (большой файл) и `app/responsive.css`.

## Известные моменты
- Демо-данных нет ни во фронтенде, ни в seed: при пустой БД страницы показывают `EmptyState` (из `components/student/StudentUi.jsx`) с подсказкой и действием. Новые страницы делать так же, без фейковых фолбэков.
- В git лежат дампы `backups/*.dump`: в них могут быть email-ы и хеши паролей.
- Docker-API запускается с `NODE_ENV=development`, поэтому `synchronize` включён и там.
- Изменения схемы всё равно оформлять миграциями (Render работает только на них). Если локальная БД уже создана `synchronize`, миграция должна это выдерживать (`IF NOT EXISTS`), как `AccountActivationAndSessions`.
- Отозванные access-токены отсекаются списком в памяти API (`auth/revoked-access.ts`): после перезапуска API такой токен может прожить до своих 15 минут. Лимиты частоты (`RateLimitGuard`) и онлайн-статус (`chat/presence.ts`: онлайн = открыто соединение Socket.IO) тоже в памяти; при нескольких экземплярах API их надо вынести в БД или Redis.
- Расписание учителя — один jsonb `{ lessons, series, overrides }`: `lessons` — разовые (`type: one_time`), `series` — еженедельные (`type: regular`, `startsOn`/`endsBefore`), `overrides["<seriesId>|<дата>|<время>"]` — статус, комментарии, `movedTo` одного занятия. Статусы: `scheduled | completed | cancelled | no_show | teacher_absent`; переносы пишутся в `history`. Разворачивание — `expandSchedule` (api) и `scheduleOccurrences` (`src/lib/schedule.js`), правила у них одинаковые.
- README местами устарел: realtime-чат и расписание в БД уже сделаны.
