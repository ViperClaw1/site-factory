import type { SharedMessageKey, SharedMessages } from "@repo/i18n/shared-messages";

export type { SharedMessageKey, SharedMessages };

// A client component gets only the strings it shows, not the whole dictionary.
export function pickMessages<K extends SharedMessageKey>(
  messages: SharedMessages,
  keys: readonly K[],
): Record<K, string> {
  const result = {} as Record<K, string>;
  for (const key of keys) result[key] = messages[key];
  return result;
}
