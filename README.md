# TurboXPD — Telegram Mini App

A starter [Telegram Mini App](https://core.telegram.org/bots/webapps) built with
**React 19**, the official **[`@telegram-apps/sdk-react`](https://docs.telegram-mini-apps.com/)**
SDK, **Tailwind CSS v4**, and **[shadcn/ui](https://ui.shadcn.com/)**.

It ships a small but complete foundation you can build a real product on:

- 🎨 **Adaptive theming** — shadcn's design tokens are mapped onto Telegram's
  theme variables (`--tg-theme-*`), so the UI automatically matches the user's
  Telegram color scheme (light/dark + accent colors). See `src/index.css`.
- 📱 **Telegram-native** — mini app / theme params / viewport / back button are
  mounted and bound to CSS variables in `src/telegram/init.ts`. The native back
  button is wired to the router in `src/telegram/BackButtonRouter.tsx`.
- 👤 **Init data** — the Profile screen reads the authenticated Telegram user
  from `initData`.
- 🧭 **Navigation** — three demo screens (Home / Profile / Settings) with a
  bottom tab bar.
- 🧪 **Works outside Telegram** — `src/telegram/mockEnv.ts` injects a mock
  Telegram environment during development, so `npm run dev` is fully usable in a
  regular browser.

## Tech stack

| Concern    | Choice                                            |
| ---------- | ------------------------------------------------- |
| Build tool | Vite 6                                            |
| Framework  | React 19 + TypeScript                             |
| Telegram   | `@telegram-apps/sdk-react` v3                     |
| Styling    | Tailwind CSS v4 (`@tailwindcss/vite`) + shadcn/ui |
| Routing    | `react-router-dom` v7                             |
| Icons      | `lucide-react`                                    |

## Getting started

```bash
npm install
npm run dev      # http://localhost:5173 — runs with a mocked Telegram env
```

### Scripts

| Command           | Description                                          |
| ----------------- | ---------------------------------------------------- |
| `npm run dev`     | Start the Vite dev server (mocked Telegram env).     |
| `npm run build`   | Type-check (`tsc -b`) and build to `dist/`.          |
| `npm run preview` | Preview the production build locally.                |
| `npm run lint`    | Run ESLint.                                          |

## Project structure

```
src/
├── main.tsx                  # entry: mock env → init SDK → render
├── App.tsx                   # routes + global Telegram helpers
├── index.css                 # Tailwind v4 + theme-token ↔ --tg-theme-* bridge
├── telegram/
│   ├── init.ts               # mount miniApp/themeParams/viewport/backButton + bindCssVars
│   ├── mockEnv.ts            # mock Telegram env for local dev (no-op in Telegram)
│   ├── ThemeSync.tsx         # toggles `.dark` from miniApp.isDark
│   └── BackButtonRouter.tsx  # native back button ↔ router
├── components/
│   ├── Layout.tsx            # viewport-sized shell + bottom nav
│   ├── BottomNav.tsx         # Home / Profile / Settings tabs
│   └── ui/                   # shadcn/ui primitives
├── lib/
│   └── api.ts                # backend fetch client (sends Telegram init data)
└── pages/
    ├── HomePage.tsx
    ├── ProfilePage.tsx       # reads initData.user
    └── SettingsPage.tsx      # reads useLaunchParams()
```

### Adding more shadcn/ui components

The project is configured for the shadcn CLI (`components.json`):

```bash
npx shadcn@latest add dialog
```

## Calling the backend API

Requests go through `src/lib/api.ts`. Every request sends the Telegram init
data that Telegram signed with the bot token:

```
Authorization: tma <initDataRaw>
```

The backend checks the signature with the bot token and finds the user from
`user.id`. The bot token never goes in this app.

```ts
import { api, ApiError } from "@/lib/api";

try {
  const units = await api.get<Unit[]>("/units");
} catch (err) {
  if (err instanceof ApiError && err.isForbidden) {
    // valid Telegram user, but not allowed by the backend
  }
}
```

### Configuration

| Variable             | Where                                                                   |
| -------------------- | ----------------------------------------------------------------------- |
| `VITE_API_URL`       | `.env.local` for dev; GitHub repo **Settings → Variables → Actions** for deploy |
| `VITE_DEV_INIT_DATA` | `.env.local` only (optional, see below)                                 |

Copy `.env.example` to `.env.local` to start.

The backend must allow CORS from the Mini App origin (e.g.
`https://<user>.github.io`) and the `Authorization` header.

### Calling the real backend from `npm run dev`

The mock environment uses a fake `hash`, so the backend rejects it with `401`.
To develop against the real backend in a browser, open the Mini App in
[Telegram Web](https://web.telegram.org), inspect the Mini App `<iframe>`, copy
the `tgWebAppData=` value from its `src` hash (up to the next `&tgWebApp…`),
URL-decode it once, and paste it into `.env.local` as `VITE_DEV_INIT_DATA`.
It stops working once it is older than the backend's `auth_date` limit.

## Deploying

A Telegram Mini App must be served over **HTTPS**. The build is a static site:

```bash
npm run build      # outputs to dist/
```

Upload `dist/` to any static host (Vercel, Netlify, Cloudflare Pages, GitHub
Pages, S3 + CloudFront, …). The Vite `base` is set to `./` (relative paths), so
it works whether you host it at a domain root or a subpath.

### Register the app with @BotFather

1. Talk to [@BotFather](https://t.me/BotFather) and create a bot (`/newbot`).
2. Create a Mini App with `/newapp` (or set a menu-button web app via
   `/mybots → Bot Settings → Menu Button`) and provide your **HTTPS** URL.
3. Open the bot in Telegram and launch the Mini App.

### Testing inside Telegram during development

`npm run dev` runs over plain HTTP on localhost, which Telegram cannot load
directly. Expose it over HTTPS with a tunnel and point your Mini App URL at it:

```bash
npm run dev
# in another terminal, e.g.:
npx cloudflared tunnel --url http://localhost:5173
# or: ngrok http 5173
```

Then set the resulting HTTPS URL as your Mini App URL in @BotFather.

## License

MIT
