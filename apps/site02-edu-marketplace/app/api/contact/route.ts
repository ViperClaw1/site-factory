import { contactStoreFromEnv, createContactHandler } from "@repo/sections/server";

// Validates the form and saves it to the shared database when the Supabase
// variables are set; otherwise answers 503, so the form never claims that
// something was saved.
export const POST = createContactHandler({ store: contactStoreFromEnv() });
