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
| `npm run sign-init-data` | Sign test init data for local backend calls ([details](#testing-locally)). |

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

All actions go through one endpoint, `POST {VITE_API_URL}/call`, with a JSON
body naming the action and its data:

```json
{ "action": "me" }
{ "action": "someAction", "data": { "...": "..." } }
```

Responses come wrapped in an envelope:

```json
{ "success": true, "result": { "...": "..." } }
```

`callApi<T>(action, data?)` builds the request (`data` is left out when not
given) and resolves with `result`. It throws `ApiError` on a non-2xx status or
when `success` is `false`. Typed wrappers per action live next to it, e.g.
`getMe()` in `src/lib/me.ts` and `getVehicleList()` in `src/lib/vehicles.ts`.

```ts
import { ApiError } from "@/lib/api";
import { getMe } from "@/lib/me";

try {
  const me = await getMe(); // { telegramUser, chatId, companyId, person }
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

See [Testing locally](#testing-locally), option 2.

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

## Testing locally

There are three levels. Use the first two day to day and the third before
releasing.

### 1. UI only, in a browser (no backend, no Telegram)

```bash
npm run dev        # http://localhost:5173
```

A mock Telegram environment (`src/telegram/mockEnv.ts`) supplies the user and
theme. Backend calls get `401`, because the mock data has a fake signature.

### 2. Browser + real backend (no Telegram)

The backend accepts any init data signed with the bot token, so you can sign
test data yourself:

```bash
cp .env.example .env.local           # set VITE_API_URL, e.g. http://localhost:8080
BOT_TOKEN=<same token as backend> npm run sign-init-data -- --id <your telegram user id> --write
npm run dev
```

- Use a Telegram user id your backend knows, or you get `403`.
  @userinfobot shows your id.
- Run `sign-init-data` again when the data gets older than the backend's
  `auth_date` limit (`401` again).
- The bot token is only read from the environment; only the signed data is
  written to `.env.local`, which git ignores.
- The backend must allow CORS from `http://localhost:5173`.
- The data only has a real bot-token `hash`. Its `signature` is a
  placeholder, so a backend that checks Telegram's Ed25519 signature instead
  of the token rejects it.

### 3. Inside real Telegram

Telegram only opens HTTPS URLs, and the app runs on the phone or desktop
client, so **both** the app and the backend must be reachable over HTTPS:

```bash
# terminal 1: backend tunnel (if the backend runs locally)
npx cloudflared tunnel --url http://localhost:8080
# put that https URL into .env.local as VITE_API_URL, and delete
# VITE_DEV_INIT_DATA (inside Telegram the real data is used anyway)

# terminal 2
npm run dev

# terminal 3: app tunnel
npx cloudflared tunnel --url http://localhost:5173
```

Set the app tunnel URL as the Mini App URL in @BotFather. Use a separate test
bot, and run the backend with **that bot's** token, because init data is
signed with the token of the bot that opened the app. `vite.config.ts` allows
`*.trycloudflare.com` and ngrok hosts; add others to `server.allowedHosts`.

Debugging inside Telegram:

- **Telegram Desktop**: Settings → Advanced → Experimental settings →
  *Enable webview inspection*, then right-click the Mini App → *Inspect*.
- **Telegram Web** (web.telegram.org): the Mini App is an iframe, so use
  the browser devtools.
- **Android**: enable *WebView debugging* in Telegram's debug menu, then
  `chrome://inspect` on your computer.
- **iOS**: Safari → Develop menu on a Mac, with the device connected.

## License

MIT
