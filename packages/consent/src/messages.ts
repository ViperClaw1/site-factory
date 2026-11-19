import type { SharedMessageKey, SharedMessages } from "@repo/i18n/shared-messages";

// Strings of the banner and the settings panel. A client component gets only
// these, not the whole dictionary.
export const CONSENT_MESSAGE_KEYS = [
  "cookie.banner.title",
  "cookie.banner.body",
  "cookie.banner.noticeLink",
  "cookie.banner.acceptAll",
  "cookie.banner.rejectAll",
  "cookie.banner.choose",
  "cookie.banner.ariaLabel",
  "cookie.panel.title",
  "cookie.panel.intro",
  "cookie.cat.necessary.title",
  "cookie.cat.necessary.desc",
  "cookie.cat.necessary.status",
  "cookie.cat.analytics.title",
  "cookie.cat.analytics.desc",
  "cookie.cat.personalization.title",
  "cookie.cat.personalization.desc",
  "cookie.cat.marketing.title",
  "cookie.cat.marketing.desc",
  "cookie.switch.on",
  "cookie.switch.off",
  "cookie.panel.save",
  "cookie.panel.acceptAll",
  "cookie.panel.rejectAll",
  "cookie.panel.close",
  "cookie.panel.saved",
  "cookie.withdraw.hint",
  "cookie.withdraw.done",
  "cookie.privacyChoicesLink",
] as const satisfies readonly SharedMessageKey[];

export type ConsentMessageKey = (typeof CONSENT_MESSAGE_KEYS)[number];
export type ConsentMessages = Record<ConsentMessageKey, string>;

export function pickConsentMessages(all: SharedMessages): ConsentMessages {
  const result = {} as ConsentMessages;
  for (const key of CONSENT_MESSAGE_KEYS) result[key] = all[key];
  return result;
}
