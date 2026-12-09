import { initData, retrieveRawInitData } from "@telegram-apps/sdk-react";

/**
 * Base URL of the backend API, e.g. "https://api.example.com".
 * Set via the VITE_API_URL env variable (see .env.example).
 */
const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

/** Error thrown for any non-2xx response. `status` lets callers tell 401/403 apart. */
export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, body: unknown, message?: string) {
    super(message ?? `API request failed with status ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }

  /** Telegram init data missing, invalid or expired. */
  get isUnauthorized(): boolean {
    return this.status === 401;
  }

  /** Init data is valid, but the backend doesn't allow this Telegram user. */
  get isForbidden(): boolean {
    return this.status === 403;
  }
}

/**
 * The raw, signed init data string Telegram passed to the Mini App.
 * The backend validates its `hash` with the bot token.
 */
function getRawInitData(): string | undefined {
  return initData.raw() ?? retrieveRawInitData();
}

/**
 * fetch() wrapper for the backend. Every request carries
 * `Authorization: tma <initDataRaw>` so the backend can verify the user.
 */
export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  if (!API_URL) {
    throw new Error("VITE_API_URL is not set — cannot call the backend.");
  }

  const headers = new Headers(options.headers);
  const raw = getRawInitData();
  if (raw) {
    headers.set("Authorization", `tma ${raw}`);
  }
  if (options.body != null && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${API_URL}${path.startsWith("/") ? path : `/${path}`}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let body: unknown = text;
  if (text && res.headers.get("Content-Type")?.includes("application/json")) {
    try {
      body = JSON.parse(text);
    } catch {
      // leave body as text
    }
  }

  if (!res.ok) {
    throw new ApiError(res.status, body);
  }
  return (text ? body : undefined) as T;
}

/** Envelope every `/call` response is wrapped in. */
export interface CallResponse<T> {
  success: boolean;
  result: T;
}

/**
 * Calls a backend action. All actions go through one endpoint:
 * `POST {VITE_API_URL}/call` with JSON body `{ action, data }`.
 * `data` is left out of the body when not given (e.g. `callApi("me")`).
 *
 * Resolves with the envelope's `result`. Throws `ApiError` on a non-2xx
 * status, or when the backend answers `success: false` (then `body` holds
 * the whole response).
 */
export async function callApi<T = unknown>(
  action: string,
  data?: unknown,
  options: RequestInit = {}
): Promise<T> {
  const body = data === undefined ? { action } : { action, data };
  const res = await apiFetch<CallResponse<T>>("/call", {
    ...options,
    method: "POST",
    body: JSON.stringify(body),
  });

  if (!res || typeof res !== "object" || !res.success) {
    throw new ApiError(200, res, `API action "${action}" failed`);
  }
  return res.result;
}
