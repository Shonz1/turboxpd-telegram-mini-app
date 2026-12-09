/// <reference types="vite/client" />

/** App version, injected at build time from package.json (see vite.config.ts). */
declare const APP_VERSION: string;

interface ImportMetaEnv {
  /** Backend API base URL, e.g. "https://api.example.com". */
  readonly VITE_API_URL?: string;
  /**
   * Dev only: a REAL raw init data string copied from Telegram, used by the
   * mock environment instead of the fake one so backend signature checks pass.
   */
  readonly VITE_DEV_INIT_DATA?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
