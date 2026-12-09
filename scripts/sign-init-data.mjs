#!/usr/bin/env node
/**
 * Creates Telegram init data signed with YOUR bot token, for local testing
 * against the backend without opening Telegram.
 *
 *   BOT_TOKEN=123:ABC npm run sign-init-data -- --id 123456789 --write
 *
 * Options:
 *   --id <n>          Telegram user id (use one your backend knows/links). Required.
 *   --first-name <s>  Default "Dev".
 *   --username <s>    Optional.
 *   --lang <code>     Default "en".
 *   --write           Save as VITE_DEV_INIT_DATA in .env.local instead of printing.
 *
 * The token is only read from the environment and never written anywhere.
 * Only the `hash` is real (HMAC with the bot token). `signature` is a
 * placeholder, so a backend that checks Telegram's Ed25519 signature
 * (third-party validation) will reject this data.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    id: { type: "string" },
    "first-name": { type: "string", default: "Dev" },
    username: { type: "string" },
    lang: { type: "string", default: "en" },
    write: { type: "boolean", default: false },
  },
});

const botToken = process.env.BOT_TOKEN;
if (!botToken) {
  console.error("Set BOT_TOKEN in the environment (the same token your backend uses).");
  process.exit(1);
}
if (!values.id || !/^\d+$/.test(values.id)) {
  console.error("Pass --id <telegram user id>.");
  process.exit(1);
}

const user = {
  id: Number(values.id),
  first_name: values["first-name"],
  ...(values.username ? { username: values.username } : {}),
  language_code: values.lang,
  allows_write_to_pm: true,
};

const fields = {
  auth_date: String(Math.floor(Date.now() / 1000)),
  chat_instance: "-1234567890123456789",
  chat_type: "sender",
  // Real init data always has an Ed25519 `signature`, and some validators
  // require the field. Only Telegram can make a real one; the bot-token
  // `hash` below covers this placeholder, so hash validation passes.
  signature: "local-dev-signature",
  user: JSON.stringify(user),
};

// Same algorithm the backend verifies:
// secret = HMAC_SHA256(key "WebAppData", bot token)
// hash   = hex HMAC_SHA256(secret, sorted "key=value" lines joined by "\n")
const dataCheckString = Object.keys(fields)
  .sort()
  .map((k) => `${k}=${fields[k]}`)
  .join("\n");
const secret = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
const hash = crypto.createHmac("sha256", secret).update(dataCheckString).digest("hex");

const raw = new URLSearchParams({ ...fields, hash }).toString();

if (!values.write) {
  console.log(raw);
  process.exit(0);
}

const envPath = path.resolve(process.cwd(), ".env.local");
const line = `VITE_DEV_INIT_DATA=${raw}`;
const current = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
const next = /^VITE_DEV_INIT_DATA=.*$/m.test(current)
  ? current.replace(/^VITE_DEV_INIT_DATA=.*$/m, line)
  : `${current}${current && !current.endsWith("\n") ? "\n" : ""}${line}\n`;
fs.writeFileSync(envPath, next);
console.log(`Wrote VITE_DEV_INIT_DATA to ${envPath} (user id ${user.id}). Restart \`npm run dev\`.`);
