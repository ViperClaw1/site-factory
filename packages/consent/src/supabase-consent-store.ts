import { supabaseRestFromEnv, type SupabaseRest } from "@repo/sections/server";
import type { ConsentRecord, ConsentStore } from "./server";

// Writes banner decisions through the database function `record_consent`, one
// call per record (append-only: giving and withdrawing are both rows). The site
// is the one named by NEXT_PUBLIC_SITE_SLUG, not ConsentRecord.site.
export function createSupabaseConsentStore(rest: SupabaseRest): ConsentStore {
  return {
    async record(records: readonly ConsentRecord[]) {
      const siteId = await rest.siteId();
      for (const record of records) {
        await rest.rpc("record_consent", {
          p_purpose: record.purpose,
          p_granted: record.granted,
          p_source: record.source,
          p_visitor_id: record.visitor_id,
          p_site_id: siteId,
          p_locale: record.locale,
          p_text_version: record.text_version,
        });
      }
    },
  };
}

// undefined when the database is not configured: the handler then answers 204.
export function consentStoreFromEnv(
  env: Record<string, string | undefined> = process.env,
  options: { timeoutMs?: number } = {},
): ConsentStore | undefined {
  const rest = supabaseRestFromEnv(env, options);
  return rest ? createSupabaseConsentStore(rest) : undefined;
}
