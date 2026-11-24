import { consentStoreFromEnv, createConsentHandler } from "@repo/consent/server";

// Records the visitor's cookie decision in the shared database when the
// Supabase variables are set; otherwise answers 204 and writes nothing. The
// decision itself lives in the visitor's cookie.
export const POST = createConsentHandler({ site: "site02", store: consentStoreFromEnv() });
