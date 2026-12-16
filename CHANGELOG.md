# Журнал изменений FlowEdu

Новые записи добавляются **сверху**. Формат одной записи:

```
## ГГГГ-ММ-ДД — краткое название
- Что сделано и зачем.
- Затронутые файлы/модули: `путь/к/файлу`, ...
- Миграция БД / новые переменные .env (если есть).
```

---

## 2026-12-16 — Меню звонка в тёмной теме, язык — в настройках профиля
- **Меню «Видеозвонок / Аудиозвонок»** (`CallMenu`): цвет текста (`#334155`), фон (`#fff`) и подсветка при наведении (`#eef2ff`) были зашиты под светлую тему — в тёмной текст сливался с фоном, а наведение давало белое пятно. Теперь `var(--flow-title)`, `var(--flow-surface)`, `var(--flow-hover)`, иконки — `var(--bs-primary)`; в тёмной теме тень гуще. Добавлены тёмные стили для `alert-info` (плашка «Звоним · класс · Видеозвонок» у учителя) и `alert-warning` — раньше они оставались светлыми.
- **Выбор языка.** В кабинете переключатель AZ/RU/EN убран из верхней панели; язык выбирается в настройках профиля — поле «Язык интерфейса» перенесено в блок «Личные данные» (рядом с часовым поясом), меняет язык сразу и сохраняется в профиле. Блок «Уведомления и язык» стал «Уведомления» (у админа его нет). На публичных страницах (лендинг, вход, регистрация) переключатель остался. Ключ `profile.notificationsLang` удалён, текст `profile.languageHelp` обновлён.
- Файлы: `src/app/globals.css`, `src/components/ProfileForm.jsx`, `src/components/Topbar.jsx`, `src/lib/i18n/messages/{en,ru,az}.js`.
- Проверено в браузере (next dev на 3002 + локальный docker-API): профиль админа — поле языка в «Личных данных», в шапке переключателя нет; меню звонка и плашка звонка в тёмной теме (образец с теми же классами на странице).

## 2026-12-16 — Скрипт создания администратора
- `npm run admin:create --workspace api -- --email <email> --name <имя> --password <пароль>` создаёт активного администратора (`role = 3`) с паролем (bcrypt). Повторный запуск для того же email обновляет пароль и имя; email другой роли не трогается. БД — из `.env` (`DATABASE_URL` или `DATABASE_HOST/...`).
- Создан админ `admin@gmail.com` («Рама») в БД на Render и в локальной БД (локально такой аккаунт уже был — обновлены пароль и имя).
- Локальная БД отставала от сущностей (не было `users.status` и др.): пересобран docker-API (`docker compose up -d --build api`), `synchronize` обновил схему. Таблица `migrations` в локальной БД по-прежнему пустая.
- Файлы: `api/src/database/create-admin.ts`, `api/package.json`, `CLAUDE.md`.
- Проверено: локально `POST /api/auth/login` — 200; на Render запись есть (`role 3`, `active`, хеш пароля совпадает).

## 2026-12-16 — Переключатель языка — своё меню вместо системного select
- `LanguageSwitcher` был нативным `<select>`: список AZ/RU/EN открывался системным окном (в тёмной теме — белым) и выглядел чужеродно. Теперь это кнопка-«пилюля» (глобус, код языка, стрелка) и выпадающее меню в стиле меню профиля: бейдж кода, полное название языка, галочка у текущего; выбранный выделен цветом primary. Закрывается кликом/тапом снаружи и Esc. Роли `menu`/`menuitemradio`, `lang` у каждого пункта.
- Файлы: `src/components/LanguageSwitcher.jsx`, `src/app/globals.css`.
- Проверено в браузере (next dev, 3002): лендинг на телефонной ширине, светлая и тёмная тема, переключение AZ → RU → AZ.

## 2026-12-16 — Новая иконка приложения
- Иконка нарисована контурами (раньше буква «F» была текстом и зависела от шрифта): «F», у которой верхняя и средняя черты — волны («flow»), и жёлтая точка (`#fbbf24`, цвет warning проекта). Фон — прежний градиент `#4f46e5 → #0ea5e9`.
- Добавлены PNG: `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (с отступом под маски Android, исходник `icon-maskable.svg`), `apple-touch-icon.png` (180, без скругления — iOS скругляет сам), `badge-96.png` (белый силуэт для строки состояния Android).
- Манифест перечисляет SVG и PNG-иконки; в `metadata.icons` (layout) — favicon и apple-touch-icon. Уведомления используют `icon-192.png` (SVG в уведомлениях Android не показывается) и `badge-96.png`.
- Файлы: `public/{icon.svg,icon-maskable.svg,icon-192.png,icon-512.png,icon-maskable-512.png,apple-touch-icon.png,badge-96.png}`, `src/app/manifest.js`, `src/app/layout.jsx`, `src/lib/notify.js`.
- Проверено: next dev — все файлы и манифест отдаются (200), в `<head>` есть `icon` и `apple-touch-icon`.

## 2026-12-16 — Весь интерфейс на RU/EN/AZ
- Переведены все оставшиеся страницы и компоненты: кабинет ученика (главная, классы, уроки, слова, задания, расписание), кабинет учителя (главная, классы и звонки, ученики, расписание, материалы, каталог, доски, медиатека, конструктор уроков и все редакторы упражнений, выдача и проверка ДЗ), плеер урока, чаты (лента сообщений, меню, подтверждения, «информация о сообщении», голосовые), активация аккаунта, список устройств, админ-каталог и заглушки админки, заголовки страниц, тексты браузерных уведомлений. Множественные числа — через `key.one/few/many/other` (в русском все четыре формы). Даты и время форматируются в локали выбранного языка.
- Словари разбиты по областям: `src/lib/i18n/messages/{common,student,teacher,schedule,materials}.js` (формат `{ ключ: [en, ru, az] }`), они вливаются в базовые `en/ru/az.js`.
- Хелперы `lib/{schedule,homework,plan,materials,lesson-content,media}.js` принимают `t` последним аргументом (по умолчанию английский `defaultT`). Константы с подписями (`EXERCISE_TYPES`, `SHOW_ANSWERS`, вкладки, фильтры, `SETTINGS_FIELDS`) хранят ключи, компоненты выводят `t(item.label)`. `AdminSectionPage` принимает `section`, `AdminOnly` — серверный компонент на `getT`.
- На английском остаются: тексты ошибок API, подзаголовки чатов из API (например, «Support chat»), содержимое уроков по умолчанию (названия новых упражнений и разделов, примеры текстов) — это контент, который учитель редактирует.
- Исправлено попутно: в упражнении «выбор в предложении» (`InlineChoice` в `LessonPlayer.jsx`) переменная `attempt` не была объявлена — при неверном ответе с включённой проверкой урок падал с ReferenceError.
- Файлы: `src/lib/i18n/messages/*`, `src/lib/{schedule,homework,plan,materials,lesson-content,media}.js`, `src/components/**` (student/, teacher/, material-builder/, materials/, media/, admin/, LessonPlayer, LessonBuilder, BoardEditor, MessageThread, ScheduleView, StudentsView, Class*, Chat*, Message*, useChatSync, useVoiceRecorder, useMenuAlerts, ActivateAccountForm, SessionsCard, ThemeToggle, ModalShell, LocalTime, LiveKitRoom и др.), `src/app/(app)/**/page.jsx`, `src/app/activate/page.jsx`, `CLAUDE.md`.
- Проверено: `next build`; проверка на необъявленные имена (tsc --checkJs); скрипт сверки ключей (все используемые ключи есть в словарях). В браузере (next dev на 3002 + docker-API старой сборки) на RU и AZ: материалы, классы, расписание, задания, сообщения, профиль, окно нового материала, конструктор. Список устройств в профиле на docker-API отдаёт 404: образ API собран 9 декабря, раньше появления `/auth/sessions`.

## 2026-12-16 — Языки RU/EN/AZ, чат поддержки на телефоне, фото в чатах, звук и уведомления, часовые пояса, «забыл пароль» в профиле
- **Локализация (основа + первые экраны).** Языки `az`, `ru`, `en`. Выбор хранится в cookie `flowedu_lang` (его читают серверные компоненты) и у вошедших — в `preferences.language`. По умолчанию: cookie → язык браузера (Accept-Language: az/ru/en) → английский. Переключатель AZ/RU/EN — в шапке кабинета и на публичных страницах; в профиле — список «Язык интерфейса» для всех ролей (раньше только у ученика и без эффекта). На новом устройстве язык из профиля применяется при загрузке. Словари: `src/lib/i18n/messages/{en,ru,az}.js` (плоские ключи, недостающий ключ берётся из `en`). Клиент: `useI18n()` из `I18nProvider`; сервер: `getT()` из `src/lib/i18n/server.js`. Переведены: меню, шапка, лендинг, вход/регистрация/сброс пароля, профиль, личные чаты, чат поддержки, блок заданий на главной ученика. **Остальные страницы пока на английском**, как и тексты ошибок API.
- **Чат поддержки на телефоне:** кнопка «больше/меньше» ничего не меняла (обе размеры в `responsive.css` были одинаковые). Теперь обычный — до 440px (≈58% экрана), большой — вся высота над кнопкой.
- **Фото собеседника в личном чате:** API отдавал в `members` только имя, а фото бралось из localStorage своего браузера — поэтому ученик не видел фото учителя. Теперь `GET /conversations` для личного чата отдаёт `members: [{ id, name, avatarUrl }]`; фото показывается в списке и в шапке открытого чата.
- **Чаты в списке разделены:** каждый — отдельная карточка с рамкой и отступом (в светлой теме раньше были прозрачными до наведения).
- **Звук новых сообщений:** каждый сигнал создавал новый `AudioContext` без жеста пользователя, а браузеры такой контекст держат «suspended» — звука не было. Теперь один общий контекст, разблокируется при первом клике/нажатии на странице (`unlockChimeOnGesture`).
- **Уведомления браузера:** добавлен service worker `public/sw.js` (Android Chrome не умеет `new Notification()`), манифест `src/app/manifest.js` + `public/icon.svg` (на iPhone/iPad уведомления есть только у сайта, добавленного на экран «Домой», iOS 16.4+). Вместо общего «браузер не поддерживает» профиль объясняет причину: нет https, iOS без установки на экран, запрет в настройках сайта. Клик по уведомлению открывает нужный чат (`/messages?c=…`). Логика — `src/lib/notify.js`.
- **Главная ученика:** «No open assignments. Nice work!» показывалось и тем, у кого заданий не было вообще. Теперь похвала — только если есть сданные задания; иначе «заданий пока нет».
- **Часовые пояса:** вместо 7 зашитых — все IANA-пояса браузера с текущим смещением UTC, отсортированы по смещению. В профиле подсказка «на этом устройстве …» с кнопкой «Использовать». При регистрации учителя пояс берётся из браузера (раньше всегда Europe/Moscow), в приглашении ученика по умолчанию — пояс учителя. API принимает любой валидный IANA-пояс (`IsTimeZone` в `api/src/auth/timezones.ts`) в регистрации, приглашении и профиле (в профиле раньше принималась любая строка).
- **Забыл текущий пароль (профиль):** ссылка «Забыли текущий пароль?» отправляет обычное письмо сброса на email аккаунта (`POST /auth/forgot-password`), ссылка действует 1 час.
- `PreferencesDto.language`: добавлен `az`.
- Файлы: `api/src/chat/chat.service.ts`, `api/src/auth/timezones.ts`, `api/src/auth/auth.service.ts`, `api/src/auth/dto/{register,invite-student,update-profile}.dto.ts`, `src/lib/i18n/*`, `src/components/{I18nProvider,LanguageSwitcher}.jsx`, `src/app/layout.jsx`, `src/app/manifest.js`, `public/sw.js`, `public/icon.svg`, `src/lib/{chime,notify,timezones}.js`, `src/components/{Sidebar,Topbar,ProfileForm,ChatView,ConversationList,SupportChatWidget,AuthForm,ForgotPasswordForm,ResetPasswordForm,StudentsView,useMenuAlerts}.jsx|js`, `src/components/landing/*`, `src/components/student/StudentDashboard.jsx`, `src/app/{login,register}/page.jsx`, `src/app/(app)/student/settings/page.jsx`, `src/app/globals.css`, `src/app/responsive.css`, `.claude/launch.json`, `CLAUDE.md`.
- Проверено: `npm run build` (tsc api + next build). В браузере (next dev на 3002 + docker-API старой сборки): переключение языка на лендинге/регистрации/в кабинете, регистрация учителя, профиль (список поясов, подсказка пояса устройства, письмо сброса, текст про заблокированные уведомления), регистрация `sw.js`, размеры чата поддержки на 375×812 (440px / 732px). Не проверено вживую: фото собеседника и звук/уведомление при входящем сообщении (нужны новая сборка API и второй пользователь).

## 2026-12-15 — Фон под окнами в тёмной теме без размытия
- Под окнами (`ModalShell`) в тёмной теме убрано размытие (`backdrop-filter: blur`): страница за окном теперь чёткая, только затемнена (`rgba(2, 6, 23, 0.6)` вместо 0.72). Рамка и тень окна остались.
- Файлы: `src/app/globals.css`.

## 2026-12-15 — Личные чаты учитель–ученик создаются без гонки (500 при первом входе)
- При первой загрузке кабинета учителя несколько запросов (`unreadTotal` и др.) одновременно вызывали `ChatService.ensureConversations` и создавали одну и ту же личную беседу; проигравшие падали с 500 `duplicate key value violates unique constraint "UQ_direct_conversation"`. Теперь `ensureDirect` вставляет беседу через `INSERT ... ON CONFLICT DO NOTHING` и затем читает строку, которая уже есть. Схема не менялась.
- Групповые беседы в `ensureConversations` по-прежнему создаются через «найти, иначе сохранить»: уникального ограничения на `groupId` нет, поэтому при гонке там возможен дубль (без 500).
- Файлы: `api/src/chat/chat.service.ts`.
- Проверено: `tsc` api; 20 параллельных вызовов `ensureDirect` на временной локальной БД — 0 ошибок и одна строка (старая логика на том же тесте — 19 ошибок 23505).

## 2026-12-15 — Расписание: тип и статус урока, перенос с историей, проверки на сервере
- **Тип и статус разделены.** Тип планирования — поле `type`: `one_time` (разовый, массив `lessons`) и `regular` (еженедельный, массив `series`). Статусы: `scheduled`, `completed`, `cancelled`, `no_show`, `teacher_absent` (в интерфейсе Scheduled / Completed / Cancelled / No-show / Teacher absent). Completed, No-show и Teacher absent ставятся только после начала урока.
- **Изменения уроков идут только через API с проверками.** Новые маршруты учителя: `POST /schedule/lessons` (создать), `POST /schedule/lessons/reschedule` (перенести), `POST /schedule/lessons/status`, `POST /schedule/lessons/comments`. Каждый в транзакции с блокировкой строки `teacher_schedules` проверяет: класс принадлежит учителю, время не в прошлом (для регулярного — первое занятие), нет пересечений по времени у учителя и у всех учеников класса, в том числе с уроками у других учителей (отменённые не считаются, регулярные проверяются на 26 недель вперёд). Ответ — обновлённое расписание. `PUT /schedule` теперь сохраняет только рабочие часы и часовой пояс; `data` принимается лишь один раз, для импорта копии из браузера в пустое расписание (только уроки своих классов).
- **Перенос с историей.** У урока сохраняется `history`: старое и новое время (`fromStartsAt`, `toStartsAt`), длительность, `scope`, кто и когда перенёс. Регулярный урок: «Only this lesson» — запись в `overrides[key].movedTo`, занятие показывается на новом времени; «This and all following lessons» — старая серия получает `endsBefore` (дата занятия), создаётся новая серия с `startsOn` = новая дата и `continuedFrom`. У новых регулярных уроков есть `startsOn`: раньше серия показывалась и в прошедших неделях.
- **Интерфейс.** Прошедшие ячейки сетки заштрихованы и не открывают форму. Ошибки API (прошедшее время, конфликт) показываются в окне. В окне урока — пять кнопок статуса, кнопка Reschedule (дата, время, длительность, для регулярного — выбор «только это / это и следующие») и история переносов. Новые стили статусов no_show/teacher_absent, `status-canceled` → `status-cancelled`.
- Общая логика разворачивания расписания: `expandSchedule` (API) и новая `scheduleOccurrences` (`src/lib/schedule.js`, на ней же `lessonsOnDay`) — учитывают `startsOn`/`endsBefore` и перенесённые занятия.
- **Миграция** `1797400000000-ScheduleLessonTypesAndStatuses` (только данные jsonb, без изменения колонок): всем урокам проставляется `type`, статусы приводятся к новым (`canceled` → `cancelled`) в уроках, сериях и overrides. `down` возвращает старые статусы.
- Файлы: `api/src/student/schedule-utils.ts`, `api/src/student/schedule.service.ts`, `api/src/student/student.controller.ts`, `api/src/student/dto/student.dto.ts`, `api/src/database/migrations/1797400000000-ScheduleLessonTypesAndStatuses.ts`, `src/lib/schedule.js`, `src/components/ScheduleView.jsx`, `src/components/teacher/TeacherDashboard.jsx`, `src/components/student/StudentUi.jsx`, `src/app/globals.css`, `CLAUDE.md`.
- История серии («это и следующие») показывается только у занятий новой серии (`continuedFrom`), а не у прошлых занятий старой.
- Проверено на копии локальной БД (`flowedu_test`, созданной из `flowedu`; `DATABASE_URL` подменён на локальный): миграция `up` → `down` → `up` (`canceled` ↔ `cancelled`, `type` добавляется и убирается), после неё `migration:generate` — «No changes in database schema». API: 400 на прошлое время (разовый, регулярный, перенос), 404 на чужой класс, 403 для ученика, 409 на конфликт у учителя и у ученика с уроком другого учителя, перенос разового и регулярного (одно занятие и «это и следующие») с историей, Completed до начала — 400, перенос отменённого — 400, `PUT /schedule` с `data` поверх расписания — 400; ученик видит перенесённое занятие на новом времени. В браузере: прошедшие ячейки не кликаются, создание урока, конфликт в форме, перенос одного занятия, Cancelled, комментарий, Completed для прошедшего урока.
- Внимание: `DATABASE_URL` в `.env` указывает на БД Render — `npm run dev` и `migration:*` с этим `.env` работают с ней, а не с локальной.

## 2026-12-15 — Настоящий онлайн-статус, микрофон справа, окна в тёмной теме, без действий у учеников
- **Онлайн/офлайн.** Раньше статус был поддельным: API не отдавал присутствие, и `ClassParticipants` показывал первого ученика «Online» всегда. Теперь ученик «Online», пока у него открыто приложение (соединение Socket.IO; его держит боковое меню на каждой странице кабинета). Счётчик соединений по пользователю — в памяти (`api/src/chat/presence.ts`), обновляется в `ChatGateway` при подключении/отключении. Новый маршрут `GET /classes/:id/presence` (только владелец класса) → `{ online: [userId] }`. Вкладка Participants у учителя опрашивает его раз в 15 с и при возврате на вкладку браузера; пока ответа нет, статус не показывается. После закрытия приложения статус гаснет сразу, при обрыве связи — по heartbeat Socket.IO (до ~1 минуты).
- **Микрофон** в поле ввода чата перенесён вправо, на место кнопки отправки: при пустом поле — микрофон, как только есть текст или вложение — стрелка отправки.
- **Окна в тёмной теме** (Edit class и все `ModalShell`): затемнение фона сильнее, окно чуть светлее (`#16233a`) с рамкой и тенью — больше не сливается со страницей. Выбранный тип урока в форме класса в тёмной теме был светлой плашкой с невидимым текстом (Bootstrap `.bg-primary-subtle` с `!important`) — исправлено.
- **Students:** колонка Action (Resend invite, Hide/Restore) и переключатель Active/Hidden временно скрыты флагом `SHOW_ROW_ACTIONS = false`; пока он выключен, показываются все ученики, включая ранее скрытые.
- Файлы: `api/src/chat/presence.ts` (новый), `api/src/chat/chat.gateway.ts`, `api/src/calls/calls.service.ts`, `api/src/calls/calls.controller.ts`, `src/components/ClassParticipants.jsx`, `src/components/TeacherClassesView.jsx`, `src/components/MessageThread.jsx`, `src/components/StudentsView.jsx`, `src/app/globals.css`, `CLAUDE.md`.
- Проверено: `tsc` api, сборка JSX; вид окна в тёмной теме и поле ввода — на тестовой разметке. Онлайн-статус вживую (два браузера, учитель и ученик) не проверялся.

## 2026-12-15 — Меню чата и сообщений больше не растягиваются на весь экран
- Меню «⋮» → «Clear chat» (в классе учителя и других чатах) и контекстные меню сообщений тянулись до правого края экрана: у `.flow-board-dropdown` есть `right: 0`, а эти меню позиционируются через `top/left`, так что ширина считалась от `left` до края. Для `.flow-message-menu` и `.flow-message-actions` теперь `right: auto`; меню «Clear chat» шириной по содержимому (`flow-chat-options-menu`).
- `MessageContextMenu` принимает необязательный `className`. Меню материалов (`ActionMenu`) не затронуто — оно задаёт `right` само.
- Файлы: `src/app/globals.css`, `src/components/MessageContextMenu.jsx`, `src/components/ChatOptionsMenu.jsx`.

## 2026-12-15 — Кнопка чата с админом скрыта внутри класса
- Плавающая кнопка поддержки (написать админу) перекрывала содержимое класса. Теперь она скрыта, пока открыт класс: у ученика на странице `/student/classes/[classId]`, у учителя — когда в «Classes» выбран класс. На остальных страницах кнопка на месте.
- Как: открытый класс помечен классом `flow-class-open`, правило `body:has(.flow-class-open) .flow-support-widget { display: none }`.
- Файлы: `src/app/globals.css`, `src/components/student/StudentClassDetail.jsx`, `src/components/TeacherClassesView.jsx`.

## 2026-12-15 — В индивидуальном классе только один ученик
- API: `POST /classes/:id/members` в класс с типом `individual`, где уже есть ученик, отвечает 400 «An individual class can have only one student»; `PATCH /classes/:id` со сменой типа на `individual` при двух и более учениках — 400 с просьбой сначала убрать лишних.
- Форма класса: при типе Individual выбор ученика заменяет предыдущий (только один отмечен), над списком — подсказка; если тип сменили на Individual, а отмечено несколько, подсказка красная и сохранение блокируется с ошибкой. При редактировании сначала удаляются снятые ученики, потом сохраняется тип, потом добавляются новые — иначе смена «Group → Individual» упиралась бы в проверку API.
- Файлы: `api/src/calls/calls.service.ts`, `src/components/ClassForm.jsx`.
- Проверено: `tsc` api, сборка JSX формы. Вживую (с БД и входом учителя) не проверялось.

## 2026-12-15 — Кнопка меню на телефоне перенесена в шапку
- На экранах уже 768px кнопка меню (☰) больше не висит внизу слева: она перекрывала кнопку смайликов в поле ввода чата и низ страницы. Теперь она в верхней панели слева, сразу перед логотипом FlowEdu (как в большинстве приложений): кнопка 40×40 без рамки и фона, подсветка при наведении; логотип на телефоне чуть меньше (1.25rem) и выровнен по кнопке.
- Файлы: `src/app/responsive.css`.

## 2026-12-14 — Звук новых сообщений и счётчики у учителя
- Звук нового сообщения теперь включён по умолчанию (выключается в настройках: «Sound for new messages»). Он играет, если этот чат не открыт перед пользователем (вкладка скрыта, открыта другая страница или другой чат, свёрнут виджет поддержки). При нескольких открытых вкладках звук играет один раз.
- Учитель тоже получает звук, браузерные уведомления, значок непрочитанных на «Messages» (личные чаты) и «Classes» (чаты классов); раньше это было только у ученика. В настройках профиля учителя появился блок «Notifications».
- Число непрочитанных показывается и в заголовке вкладки: «(3) FlowEdu». Счётчики в списке чатов были и остались.
- Файлы: `src/components/useMenuAlerts.js` (бывший `student/useStudentAlerts.js`), `src/lib/chime.js`, `src/lib/chat-socket.js` (какие чаты открыты на экране), `src/components/useChatSync.js` (параметр `onScreen`), `SupportChatWidget.jsx`, `Sidebar.jsx`, `ProfileForm.jsx`.

## 2026-12-14 — Скрипт создания активного ученика без письма
- `npm run student:create --workspace api -- --teacher <email учителя> --email <email> --name <имя> --password <пароль>` создаёт ученика сразу со статусом `active` и паролем, с профилем студента и связью с учителем (`entitlements`), как после приглашения и активации. Нужен, пока письма не отправляются. Повторный запуск для того же email не создаёт дубль: задаёт пароль, активирует и добавляет связь, если её нет. Пароль можно передать через `STUDENT_PASSWORD`.
- Файлы: `api/src/database/create-student.ts`, `api/package.json`.

## 2026-12-14 — Активация учеников по ссылке, refresh-токены и сессии
- Приглашение ученика (`POST /auth/invite`) сразу создаёт аккаунт со статусом `pending_activation` без пароля (привязка к учителю — как раньше, через `entitlements`). В письме вместо пароля — одноразовая ссылка `/activate?token=…` на 24 часа; в БД хранится только SHA-256 токена (`activation_tokens`). Ученик сам задаёт пароль → `status=active`, `activatedAt`, токен погашен; вход — отдельно (активация ≠ первый вход). Повторное приглашение того же email этим же учителем не создаёт дубль, а отправляет новую ссылку.
- Повторная отправка: учителем (`POST /auth/invite/:studentId/resend`, кнопка «Resend invite» в списке учеников) и самим учеником со страницы активации (по старой ссылке или по email). Новая ссылка отзывает старые; не чаще 1 письма в минуту и 10 в сутки на аккаунт (429 с понятным текстом); публичный запрос по email всегда отвечает одинаково. `forgot-password` для неактивированного аккаунта шлёт ссылку активации.
- Токены: access JWT 15 минут (в нём `sid` сессии), refresh 30 дней. Refresh = `<id сессии>.<секрет>`, в `user_sessions` только хеш; ротация при каждом обновлении, предыдущий токен принимается ещё 60 с (параллельные запросы), более старый — признак кражи: вся сессия отзывается. Вход/регистрация записывают `firstLoginAt` (один раз) и `lastLoginAt`.
- Сессии: `POST /auth/logout` отзывает текущую, `POST /auth/logout-all` — все, `GET /auth/sessions` и `DELETE /auth/sessions/:id` — список и выход на одном устройстве (карточка «Signed-in devices» в настройках). Смена пароля отзывает остальные сессии, сброс пароля и блокировка — все. Отозванные сессии сразу перестают принимать и уже выданные access-токены (список в памяти API, `auth/revoked-access.ts`).
- Админ: `GET /admin/users/student-stats` (Total, Active, Never logged in, Pending activation, Invitations pending, Blocked), `POST /admin/users/:id/block|unblock`. Вход заблокированного — 403 `ACCOUNT_BLOCKED`, неактивированного — 403 `ACCOUNT_NOT_ACTIVATED` со ссылкой на новую активацию.
- Фронтенд: две httpOnly cookie — `flowedu_token` (15 мин) и `flowedu_refresh` (30 дней), SameSite=Lax, Secure в production. Новый `src/proxy.js` (Next 16 Proxy) перед любой страницей, API-запросом и socket.io обновляет истёкший access-токен и подставляет свежие cookie в сам запрос; одновременные запросы делят одно обновление; при 401 cookie очищаются (без циклов). `client-api` после 401 один раз зовёт `/api/auth/refresh` и повторяет запрос. Новая страница `/activate`. Email между страницами входа и активации передаётся через `sessionStorage`, не через URL.
- Защита от частых запросов: `RateLimitGuard` (в памяти, по адресу клиента из X-Forwarded-For, который теперь передаёт прокси Next, плюс общий лимит) на login, register, refresh, activate, resend, forgot/reset-password, invite. Лог-драйвер почты в production скрывает токены в ссылках.
- Миграция `1797300000000-AccountActivationAndSessions`: `users.status/activatedAt/firstLoginAt/lastLoginAt`, `passwordHash` может быть пустым, таблицы `activation_tokens` и `user_sessions`. Существующие пользователи → `active`, `activatedAt = createdAt` (даты входа у них пустые до следующего входа). Написана с IF NOT EXISTS, чтобы работать и на локальной БД после synchronize.
- Затронутые файлы: `api/src/auth/*` (новые `session.service.ts`, `activation.service.ts`, `rate-limit.guard.ts`, `revoked-access.ts`, `admin-users.controller.ts`, `dto/activation.dto.ts`, `dto/refresh-token.dto.ts`), `api/src/database/entities/auth.entity.ts`, `user.entity.ts`, `database.module.ts`, `users/users.service.ts`, `calls/calls.service.ts` (статус в roster), `chat/chat.gateway.ts`, `mail/mail.service.ts`; `src/proxy.js`, `src/lib/session.js`, `src/lib/prefill.js`, `src/lib/auth.js`, `src/lib/client-api.js`, `src/app/api/auth/*` (новые `refresh`, `logout-all`), `src/app/api/[...slug]/route.js`, `src/app/activate/page.jsx`, `src/components/ActivateAccountForm.jsx`, `SessionsCard.jsx`, `AuthForm.jsx`, `ProfileForm.jsx`, `StudentsView.jsx`, тексты в `landing/LandingPage.jsx` и `lib/roles.js`.
- Проверено на временной локальной PostgreSQL 16 (миграции с нуля, `migration:generate` — «No changes»): 68 сценариев API (приглашение, лимиты, истёкшая/заменённая ссылка, активация, первый/последний вход, ротация, гонка двух refresh, повторное использование → отзыв семьи, logout/logout-all, смена и сброс пароля, блокировка, статистика) и 20 сценариев через Next (флаги cookie, «браузер открыт заново» — только refresh-cookie, 6 параллельных запросов → одно обновление, два аккаунта в разных браузерах, отзыв сессии → один редирект на вход); в браузере — активация, вход, список устройств, «Resend invite». С настоящей почтой и на Render не проверялось. Новых переменных .env нет.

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
