import { createConsentHandler } from "@repo/consent/server";

// Records the visitor's cookie decision. There is no consents table yet, so
// without a store this answers 204 and writes nothing; the decision itself
// lives in the visitor's cookie.
export const POST = createConsentHandler({ site: "site01" });
