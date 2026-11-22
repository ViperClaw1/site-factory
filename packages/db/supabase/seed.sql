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
-- so NULL = not decided; the fallback below (profile_field_defaults) applies.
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

-- Fallback values for empty country profile fields (not a profile value
-- itself: what the product does until the profile answers). 365 days and
-- erasure on: template 03-countries/_profile-template.md, column
-- "Пока не заполнено" of content_retention_days.
insert into profile_field_defaults (field, value, source) values
  ('content_retention_days', '365',
   'platform-standards/03-countries/_profile-template.md, «Пока не заполнено»')
on conflict (field) do update
  set value = excluded.value, source = excluded.source;

-- The two existing sites: closed contour, payments off (ADR-008).
-- A site that already exists (by slug) is left alone. In the Directus database
-- sites.domain is NOT NULL and this seed has no domain to give, so there a
-- missing site is not created (it is created in Directus with its domain);
-- on a fresh database domain is nullable and both rows are inserted.
insert into sites (slug, name, status, payments_enabled, default_locale)
select v.slug, v.name, v.status, v.payments_enabled, v.default_locale
from (values
  ('path-marketplace', 'Path Marketplace', 'closed', false, 'en'),
  ('edu-marketplace', 'Edu Marketplace', 'closed', false, 'en')
) as v (slug, name, status, payments_enabled, default_locale)
where not exists (select 1 from sites s where s.slug = v.slug)
  and not exists (
    select 1 from pg_attribute a
     where a.attrelid = 'public.sites'::regclass and a.attname = 'domain' and a.attnotnull
  );
