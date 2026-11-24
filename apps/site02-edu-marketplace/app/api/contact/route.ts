import { createContactHandler } from "@repo/sections/server";

// Validates the form and refuses with 503: there is no table for requests yet,
// so nothing is stored and the form must not claim otherwise.
export const POST = createContactHandler();
