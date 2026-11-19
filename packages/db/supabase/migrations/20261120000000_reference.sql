-- Part A, step 1: reference tables (ADR-012): languages, countries,
-- legal_entities, legal_documents, sites.
--
-- Plain SQL: no references to the `auth` schema or Supabase roles, so it
-- applies to the `directus` database as well (ADR-008, ADR-012).
--
-- Re-runnable: tables, indexes and functions are created only if missing,
-- triggers are dropped and recreated. A table that already exists is NOT
-- altered: column changes need a new migration.

create or replace function set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- languages -----------------------------------------------------------

create table if not exists languages (
  code text primary key check (code ~ '^[a-z]{2,3}$'),
  tag text not null unique,
  sort integer not null,
  rtl boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists languages_set_updated_at on languages;
create trigger languages_set_updated_at
  before update on languages
  for each row execute function set_updated_at();

-- countries -----------------------------------------------------------
-- Codes and flags only; names come from Intl.DisplayNames (rule 04).

create table if not exists countries (
  code char(2) primary key check (code ~ '^[A-Z]{2}$'),
  code3 char(3) not null unique check (code3 ~ '^[A-Z]{3}$'),
  region text not null,
  sales_enabled boolean not null default false,
  consent_model text not null default 'opt_in'
    check (consent_model in ('opt_in', 'opt_out')),
  marketing_consent_required boolean not null default true,
  min_consent_age smallint not null check (min_consent_age between 0 and 21),
  data_residency_required boolean not null default false,
  legal_profile text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists countries_set_updated_at on countries;
create trigger countries_set_updated_at
  before update on countries
  for each row execute function set_updated_at();

-- legal_entities ------------------------------------------------------
-- Empty until O-3 (which legal entity sells) is answered.

create table if not exists legal_entities (
  id uuid primary key default gen_random_uuid(),
  legal_name text not null check (btrim(legal_name) <> ''),
  short_name text not null check (btrim(short_name) <> ''),
  country_code char(2) not null references countries (code),
  registration_number text,
  tax_id text,
  -- line1, line2, city, region, postal_code, country_code; no fixed format.
  address jsonb not null default '{}'::jsonb
    check (jsonb_typeof(address) = 'object'),
  email text,
  phone text,
  is_data_controller boolean not null default false,
  dpo_contact text,
  uk_representative jsonb
    check (uk_representative is null or jsonb_typeof(uk_representative) = 'object'),
  eu_representative jsonb
    check (eu_representative is null or jsonb_typeof(eu_representative) = 'object'),
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists legal_entities_set_updated_at on legal_entities;
create trigger legal_entities_set_updated_at
  before update on legal_entities
  for each row execute function set_updated_at();

-- legal_documents -----------------------------------------------------
-- One row per kind, seller, jurisdiction, language and version. A published
-- row never changes (it can only be retired); new wording is a new version.
-- `kind` follows the standard's drafts 01-13 (05-templates/legal) plus
-- `seller_info` from ADR-012.

create table if not exists legal_documents (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in (
    'privacy_policy',
    'terms_of_use_and_sale',
    'cookie_notice',
    'your_privacy_choices',
    'accessibility_statement',
    'disclaimer',
    'refund_and_cancellation',
    'subscription_terms',
    'shipping_and_returns',
    'community_guidelines',
    'consent_to_processing',
    'ai_use_notice',
    'contact_page',
    'seller_info'
  )),
  legal_entity_id uuid references legal_entities (id),
  jurisdiction char(2) references countries (code),
  locale text not null references languages (code),
  version integer not null default 1 check (version >= 1),
  source_id uuid references legal_documents (id),
  title text not null check (btrim(title) <> ''),
  body text not null default '',
  status text not null default 'draft'
    check (status in ('draft', 'in_review', 'approved', 'published', 'retired')),
  translation text check (translation in ('human', 'machine')),
  approved_by text,
  approved_at timestamptz,
  effective_from timestamptz,
  published_at timestamptz,
  -- sha256 of body, filled by the guard trigger; consents store it.
  checksum text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint legal_documents_published_needs_entity_and_approval
    check (status <> 'published' or (legal_entity_id is not null and approved_at is not null)),
  -- a machine translation is never above draft (ADR-012)
  constraint legal_documents_machine_stays_draft
    check (translation is distinct from 'machine' or status = 'draft')
);

-- Unique per (kind, entity, jurisdiction, locale, version). The nullable
-- columns are coalesced: a plain UNIQUE treats NULLs as distinct.
create unique index if not exists legal_documents_version_key
  on legal_documents (
    kind,
    coalesce(legal_entity_id, '00000000-0000-0000-0000-000000000000'::uuid),
    coalesce(jurisdiction, '--'),
    locale,
    version
  );

create or replace function legal_documents_guard()
returns trigger as $$
begin
  if tg_op = 'DELETE' then
    if old.status in ('published', 'retired') then
      raise exception 'legal_documents: a % document cannot be deleted', old.status
        using errcode = '23001';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' and old.status in ('published', 'retired') then
    -- The only allowed change: published -> retired.
    if old.status = 'published'
       and new.status = 'retired'
       and (to_jsonb(new) - 'updated_at' - 'status')
         = (to_jsonb(old) - 'updated_at' - 'status') then
      return new;
    end if;
    raise exception 'legal_documents: a % document cannot be changed (only published -> retired)', old.status
      using errcode = '23001';
  end if;

  new.checksum = encode(sha256(convert_to(new.body, 'UTF8')), 'hex');
  return new;
end;
$$ language plpgsql;

drop trigger if exists legal_documents_guard on legal_documents;
create trigger legal_documents_guard
  before insert or update or delete on legal_documents
  for each row execute function legal_documents_guard();

drop trigger if exists legal_documents_set_updated_at on legal_documents;
create trigger legal_documents_set_updated_at
  before update on legal_documents
  for each row execute function set_updated_at();

-- sites ---------------------------------------------------------------
-- Extends the Directus collection of the same name (`logo` and the
-- translated fields are left to Directus).

create table if not exists sites (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (btrim(name) <> ''),
  domain text unique,
  status text not null default 'closed' check (status in ('closed', 'public')),
  legal_entity_id uuid references legal_entities (id),
  payments_enabled boolean not null default false,
  default_locale text not null default 'en' references languages (code),
  -- ISO codes of the sales countries (ADR-013). An array cannot carry a
  -- foreign key; the codes are validated by the trigger below.
  markets char(2)[] not null default '{}',
  support_email text,
  social_links jsonb not null default '{}'::jsonb
    check (jsonb_typeof(social_links) = 'object'),
  analytics_host text,
  theme jsonb not null default '{}'::jsonb
    check (jsonb_typeof(theme) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function sites_check_markets()
returns trigger as $$
begin
  if exists (
    select 1 from unnest(new.markets) as m(code)
    where not exists (select 1 from countries c where c.code = m.code)
  ) then
    raise exception 'sites.markets contains an unknown country code'
      using errcode = '23503';
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists sites_check_markets on sites;
create trigger sites_check_markets
  before insert or update of markets on sites
  for each row execute function sites_check_markets();

drop trigger if exists sites_set_updated_at on sites;
create trigger sites_set_updated_at
  before update on sites
  for each row execute function set_updated_at();
