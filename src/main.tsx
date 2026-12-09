import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import { initData } from "@telegram-apps/sdk-react";

// Mock the Telegram environment BEFORE anything from the SDK is initialized,
// so the app is fully workable when opened outside Telegram during development.
import { setupMockEnv } from "@/telegram/mockEnv";
import { init } from "@/telegram/init";
import { initI18n } from "@/i18n";
import { getMe } from "@/lib/me";

import App from "@/App";
import "@/index.css";

setupMockEnv();

// Telegram appends its launch params (tgWebAppData, tgWebAppVersion, etc.)
// directly to the URL hash, e.g. "#tgWebAppData=user%3D...". HashRouter
// treats the hash as the path, so the router sees "/tgWebAppData=..." and
// finds no matching route. Strip those params before the router mounts.
if (window.location.hash.startsWith("#tgWebApp")) {
  window.history.replaceState(null, "", window.location.pathname + "#/");
}

try {
  init({ debug: import.meta.env.DEV });
} catch (err) {
  console.error("Failed to initialize the Telegram SDK", err);
}

initI18n(initData.user()?.language_code);

// Fetch the current user from the backend once on launch. Runs outside React
// so StrictMode's double-mount doesn't fire it twice.
getMe()
  .then((me) => console.log("[api] me", me))
  .catch((err) => console.error("[api] me failed", err));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>
);
