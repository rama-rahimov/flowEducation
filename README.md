# flowEducation

Initial scaffold for the language-learning platform.

## Structure

- Root (`src/`) — Next.js frontend written in JavaScript.
- `api/` — NestJS backend written in TypeScript with TypeORM.
- `docker/` — Docker Compose stack for PostgreSQL, API and frontend, plus their Dockerfiles.

No `apps/` folder and no `shared/` package by design.

## Getting started

```bash
Copy-Item .env.example .env
npm install
npm run dev
```

Or run the whole project through Docker Desktop:

```bash
npm run docker:up
```

Docker Compose stack: `flowedu`. Database: `postgres:16-alpine`; API image: `flowedu-api:local`; frontend image: `flowedu-web:local`. `npm run docker:logs` follows all container logs and `npm run docker:down` stops the stack without deleting the database volume. To start only PostgreSQL, use `npm run docker:db`.

Optional demo data (teacher, two students, one group, chats and messages):

```bash
npm run seed:demo
```

If the database has no classes or private chats, the UI automatically shows built-in demo data so the layout can be reviewed. The right side of **Classes** stays empty until a class is selected; selecting a class opens its participants with online status, and chat remains available on a separate tab. `FlowEdu` sits alone in the top bar on the left and clicking it does nothing. The avatar and down arrow on the right open an animated account menu with `Profile settings`, `Pricing`, a divider, a `Light mode`/`Dark mode` action and `Log out`. The action shows `Light mode` with a sun in dark mode and `Dark mode` with a moon in light mode, and clicking it toggles the persisted navy theme. The left bar is icon-only (76 px) by default and never scrolls. On desktop it is an absolute overlay: hovering expands it to 248 px with the full navigation labels over the content, while the main area keeps exactly the same width and position. Moving the mouse away collapses it again even after clicking a link. Below 768 px it becomes a fixed left drawer with a backdrop, a floating menu button, a close button, and Escape/backdrop/link-click closing; opening it never causes horizontal scrolling. Only the main content area scrolls.

**Create class** is a button beside **Classes** rather than a sidebar item. The class name must be unique, `Individual`, `Group` or `Marathons` is required, a photo is optional (the `Choose File` control keeps readable contrast in dark mode), and the student picker can search students by name. A selected class has `Materials` and `Edit` controls next to `Participants`/`Messages`: the materials modal shows what is already selected for the class, can remove those materials, and offers `Add material` with two choices — a ready-made **Catalog** (paid items require a demo checkout confirmation) or **Create my material** (existing boards plus new text, file or link materials). Editing changes the name, lesson type, photo and students; the selected photo is stored with the class and survives reloads.

A compact chat control sits in the very bottom-right corner on every app page and opens a moderately sized admin support chat that can be enlarged or reduced. It is hidden for admin accounts and is backed by a normal direct conversation with the first user whose role is `3`, so an admin account must exist in the database. Emoji, file attachment and the message field share one rounded composer; a separate `Send` button is never shown. Once there is text, an attachment or, in **Messages**, a recording, a right-arrow control appears at the right edge of the field and sends the message. The admin support chat accepts text, emoji and files but no audio, while **Messages** also supports microphone recordings. The microphone icon is hidden as soon as any text is typed and returns when the field is empty again. The emoji picker includes a large WhatsApp-style collection with category tabs and search; emoji tiles are plain characters, not button-styled controls. Images render inline, audio gets a player, and other files download from the message bubble; attachments are stored on the message as data URLs. On the **Messages** page the composer leaves space so the corner support control never covers the send arrow.

The `Profile` page has no `Edit profile` button: the avatar is changed by clicking it, email is read-only, country and timezone are select boxes, and every other field shows its own `Save` button immediately after a change; the chosen avatar is reused in the sidebar, message list and participant lists. The sidebar section is **Messages** (`/messages`; the old `/chat` address redirects there). The **Schedule** page uses a weekly Edvibe-style grid — `Mon, 22`-style day headings across the top, hourly slots under a `Time` column and compact lesson cards in the cells. There are no filters or `Add` button: the arrows above the grid move one week back or forward, and `Set working hours` opens a modal with `From` and `To` selects, for example `10:00 to 21:00`. The end hour is inclusive, so the selected closing hour stays visible in the grid. Clicking an empty cell opens a lesson dialog with the class, duration and a `Regular lesson` on/off switch; regular lessons repeat on that weekday and time. Lesson cards open a detail dialog where the teacher can mark a lesson `Completed` (green), `Canceled` (red) or back to `Scheduled` (yellow), and both teacher and student can leave comments. Students see a read-only grid with their own timezone and can comment on lessons. The grid converts stored UTC times into the signed-in user's timezone (`Europe/Moscow` for teachers, `Asia/Baku` for students by default). Schedule data and comments are currently kept in browser storage for this UI prototype; the intended database model is `lesson_series` (weekday, time, duration, timezone), `lesson_occurrences` (starts_at, ends_at, status) and `lesson_comments` (occurrence_id, author_id, body), so comments can later be shared between teacher and student. **Materials → Boards** shows image cards plus a `Create board` card; each card has a hover menu with `Edit` and `Delete`, with a confirmation modal before deletion. Opening a board opens a full-page editor with a vertical toolbar for text, shapes, notes and images; selected elements can be dragged and resized from any corner or side handle and reordered with the subtle bring-forward/send-backward buttons, so overlapping shapes stack correctly. A compact pencil tool adds freehand strokes with a small color palette and three thicknesses. The **Students** table has an `Action` column for its buttons, and **Invite student** opens a modal with `Name`, `Email` and a timezone select.

**Materials → My materials** shows only materials the signed-in user created and always offers an `Add material` card; **Catalog** cards show the photo, title and either a level/price or `Free`. Closing the material details dialog with unsaved edits asks before discarding them. A lesson opens in a student-style player, while `Edit content` opens the builder with section and exercise panels. The included **GTA VI: the wait is almost over** sample demonstrates word study with pronunciation, flip pairs, a clickable news story with translations and dictionary saving, true/false, multiple choice, listening, a grammar scheme, inline option choice and gap fill; every scored exercise shows correct/incorrect counters.

The invite creates a student account with a generated password, stores only its hash and emails the login details. The `Forgot password?` link on the sign-in page sends a one-hour, single-use link to choose a new password. Email is sent through Gmail SMTP with an App Password. To enable real delivery, turn on two-factor authentication in the Gmail account, create an App Password and set these keys in `.env`:

```bash
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USER=your.address@gmail.com
MAIL_PASSWORD=your-app-password
MAIL_FROM=FlowEdu <your.address@gmail.com>
```

Restart with `npm run docker:up` after changing them. With `MAIL_USER` or `MAIL_PASSWORD` empty, no external service is contacted: the full email is written to the API logs in development mode, so invitations and password resets can still be tested locally.

Frontend: http://localhost:3000
API: http://localhost:3001/api/health

PostgreSQL from Docker is mapped to host port **5433** (`DATABASE_PORT=5433`) so it does not conflict with a local PostgreSQL installation on 5432. Inside the container PostgreSQL still uses 5432.

## Images and video in materials

In the material builder every section and every exercise has an **Images and video** block (`Add image`, `Add video`). Media is stored as an optional `media: []` list on the section or exercise, so older materials keep working unchanged, and it is shown above the section / exercise content in Preview.

- Images: upload from the device, search openly licensed images (Openverse, optionally Pexels) or generate with AI (OpenAI Images API). Author, license and source are kept and shown under the image.
- Video: upload a file or paste a YouTube link (checked through YouTube oEmbed and played with the embedded YouTube player; the video is never downloaded).
- **Media Library** (Materials → Media Library) keeps images and videos in separate tabs. Saving to the library is optional: the `Save to Media Library` switch is off by default.
- Files live in object storage (`STORAGE_DRIVER=s3`, any S3-compatible service) or, for development, in a local folder (`STORAGE_DRIVER=local`). PostgreSQL keeps only metadata: `media_assets` (one row per physical file or YouTube video) and `media_usages` (which material uses which file).
- Removing a file from the library never breaks lessons: a file is deleted from storage only when it is not in the library, no material uses it, and `MEDIA_ORPHAN_GRACE_HOURS` have passed.
- All settings are in `.env.example` (limits, storage, `PEXELS_API_KEY`, `OPENAI_API_KEY`, `OPENAI_IMAGE_MODEL`). Put keys in the root `.env`; the API logs at startup whether AI image generation is on. For production, where TypeORM `synchronize` is off, run `api/src/database/sql/2026-12-04-media-library.sql` once.

## Roles

Roles are stored as numbers in `users.role`:

| Value | Role |
| --- | --- |
| 1 | student |
| 2 | teacher |
| 3 | admin |

Public registration only allows student (1) and teacher (2). Admin accounts are created directly in the database:

```sql
UPDATE users SET role = 3 WHERE email = 'admin@example.com';
```

## Implemented in this first step

- npm workspaces + npm-only scripts.
- NestJS app with PostgreSQL/TypeORM connection.
- Health endpoint.
- Auth foundation: registration, login, JWT, guarded `/auth/me`.
- Base entities for users, teacher/student profiles, billing, access, lessons, words, materials, whiteboards, and chat.
- Next.js layout with left sidebar and role-based navigation.
- Login/register pages and BFF route handlers storing the token in an httpOnly cookie.
- Database-backed private chats and class chats (`conversations`, `messages`).
- Teacher class calls with a persisted `call_sessions` state. The class header has a `Call` menu with `Video call` and `Audio call`; LiveKit is gated by `LIVEKIT_ENABLED=false`, so preview mode never creates a real room or token.
- Profile page with click-to-change avatar, read-only email and inline per-field saves.
- Light/dark navy theme toggle with local persistence.
- Database-backed class creation and editing with unique names, lesson types, persistent photos and students.
- Bottom-right admin support chat, expandable/collapsible, backed by a direct conversation with an admin user.
- Rich chat messages with emoji, audio recordings and file/image attachments in private chats, plus text, emoji and file support chat.
- Top-bar account menu with profile, pricing, theme action and log out; left sidebar contains navigation only.
- Per-class material selection with removal, a paid catalog demo checkout, teacher-created materials, and board CRUD with a full-page interactive board editor.
- Teacher student invitations with generated passwords and Gmail SMTP delivery, plus forgot-password email links and one-time password reset tokens.
- Weekly teacher/student schedule with timezone conversion, green/yellow/red lesson statuses, lesson comments and a `Set working hours` modal with an inclusive end hour.
- Materials tabs for **My materials** (only user-created materials plus an `Add material` card), **Catalog**, **Boards** and **Media Library**, with unsaved-change protection and catalog prices or `Free`.
- Lesson builder and student preview with named/described sections and exercises, plus interactive word study, flip pairs, story translation/dictionary, true/false, multiple choice, listening, grammar scheme, inline option choice, gap fill and correct/incorrect progress counters.
- Overlay desktop sidebar and mobile drawer navigation that never reflow the main content.

## Not implemented yet

Real payment processing, payouts, automatic lesson logging, realtime chat delivery, PDF receipts and admin CRUD screens are still pending. The catalog checkout is a local demo confirmation and does not charge money. LiveKit connection code is present but disabled until `LIVEKIT_ENABLED=true` and credentials are configured.
