import { retrieveLaunchParams } from "@telegram-apps/sdk-react";

function isTelegramIos(): boolean {
  try {
    return retrieveLaunchParams().tgWebAppPlatform === "ios";
  } catch {
    // Not running inside Telegram (no launch params).
    return false;
  }
}

/**
 * Props for an `<a>` that starts a phone call.
 *
 * Telegram iOS's web view can't open `tel:` links, so a plain link does
 * nothing there. A link that opens in a new window goes through Telegram,
 * which hands `tel:` to iOS and shows the "Call …" sheet. Other platforms
 * (Android, desktop, browser) dial from a plain link, so they keep it.
 */
export function callLinkProps(phone: string): { href: string; target?: "_blank" } {
  const href = `tel:${phone.replace(/[^\d+]/g, "")}`;
  return isTelegramIos() ? { href, target: "_blank" } : { href };
}
