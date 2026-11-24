import { supabaseRestFromEnv, type SupabaseRest } from "@repo/sections/server";
import type { ConsentRecord, ConsentStore } from "./server";

// Writes the decisions of one banner request through the database function
// `record_consents`: a single call, hence a single transaction, so a rejected
// decision leaves nothing behind (append-only: giving and withdrawing are both
// rows). All records of a request share visitor, source, locale and text version
// (see the handler in server.ts), so those go once. The site is the one named by
// NEXT_PUBLIC_SITE_SLUG, not ConsentRecord.site.
export function createSupabaseConsentStore(rest: SupabaseRest): ConsentStore {
  return {
    async record(records: readonly ConsentRecord[]) {
      const first = records[0];
      if (!first) return;
      const siteId = await rest.siteId();
      await rest.rpc("record_consents", {
        p_decisions: records.map((r) => ({ purpose: r.purpose, granted: r.granted })),
        p_source: first.source,
        p_visitor_id: first.visitor_id,
        p_site_id: siteId,
        p_locale: first.locale,
        p_text_version: first.text_version,
      });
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
