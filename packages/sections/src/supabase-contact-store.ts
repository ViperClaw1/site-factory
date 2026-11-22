import type { ContactSubmission } from "./contact-validation";
import type { ContactStore } from "./server";
import { supabaseRestFromEnv, type SupabaseRest } from "./supabase-rest";

// Writes a contact request through the database function `submit_inquiry`,
// which stores the inquiry and its outbox event in one transaction.
//
// The form's consent tick is not a row in `consents` (there is no matching
// purpose); it travels in the payload of the inquiry. The language of the
// request is not known here (the store contract carries only the submission),
// so `p_locale` is left empty.
export function createSupabaseContactStore(rest: SupabaseRest): ContactStore {
  return {
    async save(submission: ContactSubmission) {
      const siteId = await rest.siteId();
      await rest.rpc("submit_inquiry", {
        p_site_id: siteId,
        p_kind: "contact",
        p_message: submission.message,
        p_contact_name: submission.name,
        p_contact_email: submission.email,
        p_subject: submission.subject,
        p_payload: { consent: submission.consent },
      });
    },
  };
}

// undefined when the database is not configured: the handler then answers 503.
export function contactStoreFromEnv(
  env: Record<string, string | undefined> = process.env,
  options: { timeoutMs?: number } = {},
): ContactStore | undefined {
  const rest = supabaseRestFromEnv(env, options);
  return rest ? createSupabaseContactStore(rest) : undefined;
}
