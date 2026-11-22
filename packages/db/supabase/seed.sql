-- Seed for part A. Re-runnable: languages and countries are reconciled,
-- sites are only created when missing.

-- 19 languages, same as packages/i18n/src/locales.ts (order = switcher order).
insert into languages (code, tag, sort, rtl) values
  ('en', 'en', 1, false),
  ('de', 'de', 2, false),
  ('fr', 'fr', 3, false),
  ('es', 'es', 4, false),
  ('pt', 'pt-BR', 5, false),
  ('it', 'it', 6, false),
  ('tr', 'tr', 7, false),
  ('ru', 'ru', 8, false),
  ('zh', 'zh-CN', 9, false),
  ('ja', 'ja', 10, false),
  ('ko', 'ko', 11, false),
  ('ar', 'ar', 12, true),
  ('id', 'id', 13, false),
  ('hi', 'hi', 14, false),
  ('vi', 'vi', 15, false),
  ('th', 'th', 16, false),
  ('sw', 'sw', 17, false),
  ('ha', 'ha', 18, false),
  ('am', 'am', 19, false)
on conflict (code) do update
  set tag = excluded.tag, sort = excluded.sort, rtl = excluded.rtl;

-- Launch markets, from platform-standards 05-templates/countries/countries.csv.
-- content_retention_days: from the content_retention_days line of
-- 03-countries/<code>.md; all five profiles leave it empty ("не заполнено"),
-- so NULL = not decided, nothing is erased automatically for these countries.
insert into countries (
  code, code3, region, sales_enabled, consent_model,
  marketing_consent_required, min_consent_age, data_residency_required, legal_profile, content_retention_days
) values
  ('US', 'USA', 'NA', true, 'opt_in', true, 13, false, '03-countries/us.md', null),
  ('GB', 'GBR', 'EU', true, 'opt_in', true, 13, false, '03-countries/gb.md', null),
  ('CA', 'CAN', 'NA', true, 'opt_in', true, 14, false, '03-countries/ca.md', null),
  ('AU', 'AUS', 'OC', true, 'opt_in', true, 16, false, '03-countries/au.md', null),
  ('NZ', 'NZL', 'OC', true, 'opt_in', true, 16, false, '03-countries/nz.md', null)
on conflict (code) do update set
  code3 = excluded.code3,
  region = excluded.region,
  sales_enabled = excluded.sales_enabled,
  consent_model = excluded.consent_model,
  marketing_consent_required = excluded.marketing_consent_required,
  min_consent_age = excluded.min_consent_age,
  data_residency_required = excluded.data_residency_required,
  legal_profile = excluded.legal_profile,
  content_retention_days = excluded.content_retention_days;

-- The two existing sites: closed contour, payments off (ADR-008).
insert into sites (slug, name, status, payments_enabled, default_locale) values
  ('path-marketplace', 'Path Marketplace', 'closed', false, 'en'),
  ('edu-marketplace', 'Edu Marketplace', 'closed', false, 'en')
on conflict (slug) do nothing;
