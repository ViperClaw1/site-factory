// Browser-side API for the rest of the code: what is allowed right now.
export { useConsent, CookieSettingsButton } from "./ConsentUI";
export { hasConsent, openConsentSettings } from "./store";
export {
  CONSENT_COOKIE,
  CONSENT_MAX_AGE_SECONDS,
  CONSENT_TEXT_VERSION,
  OPTIONAL_CATEGORIES,
  type ConsentCategory,
  type ConsentChoices,
  type OptionalCategory,
} from "./model";
