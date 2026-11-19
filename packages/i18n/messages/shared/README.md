# Shared section messages

Strings for the sections shared by every site (cookie and consent banner, customer emails, footer,
contact and inquiry forms, common vocabulary) in all 19 languages of the set.

- Source: Path-platform-standards, `05-templates/shared-sections-i18n/`, commit `8dd373e`. The files
  are copied byte for byte.
- English (`en.json`) is the source language. When an English string changes, its translations must be
  updated in all 18 other files.
- Status: machine translations, not reviewed by native speakers or counsel.
- Format: flat JSON, key to string, same keys in the same order as `en.json`. Keys such as
  `auth.password` are both a key and a prefix of other keys, so the files must not be expanded into
  nested objects.
- Strings use ICU MessageFormat. The keys below use `plural` or `select` and need an ICU formatter
  when they are wired in; without one they render as the raw string:
  - `cart.items.count` (plural)
  - `search.results.count` (plural)
  - `email.refundRequested.body` (plural on `{refund_days}`)
  - `email.footer.body` (select on `{action_kind}`: `request`, `order`, `subscription`, `other`)
- Load them with `loadSharedMessages()` from `@repo/i18n/shared-messages`. Missing or empty keys fall
  back to English.
- `scripts/check-shared-messages.mjs` (run by `lint`) checks keys and order, placeholders, braces,
  plural categories per language and select branches.
- No site uses these files yet.
