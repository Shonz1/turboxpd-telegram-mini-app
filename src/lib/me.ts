import { callApi } from "@/lib/api";

/** Telegram user as the backend read it from the signed init data. */
export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
  allows_write_to_pm?: boolean;
  photo_url?: string;
}

/** The person record linked to this Telegram user in the backend. */
export interface Person {
  uid: string;
  name: string;
  phone: string | null;
  email: string | null;
  status: string;
}

/** Result of the `me` action. */
export interface Me {
  telegramUser: TelegramUser;
  chatId: string;
  companyId: string;
  person: Person;
}

/** Current user: `POST /call` with `{ "action": "me" }`. */
export function getMe(): Promise<Me> {
  return callApi<Me>("me");
}
