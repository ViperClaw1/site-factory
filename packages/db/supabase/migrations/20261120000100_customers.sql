-- Part A, step 2: customers, customer_identities, consents (ADR-008).
-- Plain SQL: customers.auth_user_id is linked to auth.users in step 4.
-- Re-runnable, see step 1.

-- customers -----------------------------------------------------------

create table if not exists customers (
  id uuid primary key default gen_random_uuid(),
  -- unique, nullable; the foreign key to auth.users is added in step 4.
  auth_user_id uuid unique,
  country_code char(2) references countries (code),
  default_locale text references languages (code),
  status text not null default 'active' check (status in ('active', 'erased')),
  erased_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customers_erased_at_matches_status
    check ((status = 'erased') = (erased_at is not null))
);

drop trigger if exists customers_set_updated_at on customers;
create trigger customers_set_updated_at
  before update on customers
  for each row execute function set_updated_at();

-- customer_identities -------------------------------------------------
-- Verified identifiers only: a row exists only after verification.

create table if not exists customer_identities (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references customers (id) on delete cascade,
  kind text not null check (kind in ('email', 'phone', 'telegram', 'google', 'apple')),
  value text not null check (btrim(value) <> ''),
  verified_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customer_identities_kind_value_key unique (kind, value),
  constraint customer_identities_email_normalised
    check (kind <> 'email' or value = lower(btrim(value)))
);

create index if not exists customer_identities_customer_id_idx
  on customer_identities (customer_id);

drop trigger if exists customer_identities_set_updated_at on customer_identities;
create trigger customer_identities_set_updated_at
  before update on customer_identities
  for each row execute function set_updated_at();

-- consents ------------------------------------------------------------
-- Append-only. Withdrawal is a new row with granted = false.
-- No IP address and no User-Agent are stored (concept 4.2).
-- updated_at exists for the table convention (ADR-012) but never changes.

create table if not exists consents (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  customer_id uuid references customers (id),
  -- random uuid from the consent cookie, for visitors without an account
  visitor_id uuid,
  purpose text not null
    check (purpose in ('analytics', 'marketing_email', 'marketing_sms', 'personalization')),
  granted boolean not null,
  -- text version the person saw; both set or both null (null only while no
  -- legal document is published yet).
  document_id uuid references legal_documents (id),
  checksum text,
  -- version label of the consent text the person saw (shared-sections-texts.md,
  -- 1.5), e.g. '2026-11-v1'; independent of legal_documents.
  text_version text
    check (text_version is null
      or (char_length(text_version) between 1 and 64 and text_version !~ '[[:cntrl:]]')),
  source text not null
    check (source in ('banner', 'account', 'checkout', 'contact_form', 'email_link')),
  site_id uuid references sites (id),
  region char(2) references countries (code),
  locale text references languages (code),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint consents_has_subject
    check (customer_id is not null or visitor_id is not null),
  constraint consents_document_and_checksum_together
    check ((document_id is null) = (checksum is null))
);

create index if not exists consents_customer_idx
  on consents (customer_id, purpose, created_at desc) where customer_id is not null;
create index if not exists consents_visitor_idx
  on consents (visitor_id, purpose, created_at desc) where visitor_id is not null;

create or replace function consents_append_only()
returns trigger as $$
begin
  raise exception 'consents is append-only: % is not allowed', tg_op
    using errcode = '23001';
end;
$$ language plpgsql;

drop trigger if exists consents_no_update_delete on consents;
create trigger consents_no_update_delete
  before update or delete on consents
  for each row execute function consents_append_only();

drop trigger if exists consents_no_truncate on consents;
create trigger consents_no_truncate
  before truncate on consents
  for each statement execute function consents_append_only();

-- The latest decision per subject and purpose.
create or replace view consents_current
with (security_invoker = true) as
select distinct on (coalesce(customer_id, visitor_id), purpose)
  coalesce(customer_id, visitor_id) as subject_id,
  customer_id, visitor_id, purpose, granted, document_id, checksum, text_version,
  source, site_id, region, locale, created_at
from consents
order by coalesce(customer_id, visitor_id), purpose, created_at desc, seq desc;

-- record_consent ------------------------------------------------------
-- Writes one consent row. Nobody may execute it here; service_role gets
-- the right in step 4.

-- The signature changed (p_text_version added): drop the previous one.
drop function if exists record_consent(text, boolean, text, uuid, uuid, uuid, uuid, text, text);

create or replace function record_consent(
  p_purpose text,
  p_granted boolean,
  p_source text,
  p_customer_id uuid default null,
  p_visitor_id uuid default null,
  p_document_id uuid default null,
  p_site_id uuid default null,
  p_region text default null,
  p_locale text default null,
  p_text_version text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_checksum text;
  v_id uuid;
begin
  if p_customer_id is null and p_visitor_id is null then
    raise exception 'record_consent: customer_id or visitor_id is required'
      using errcode = '22023';
  end if;
  if p_granted is null then
    raise exception 'record_consent: granted is required' using errcode = '22023';
  end if;
  if p_purpose is null or p_purpose not in
     ('analytics', 'marketing_email', 'marketing_sms', 'personalization') then
    raise exception 'record_consent: unknown purpose' using errcode = '22023';
  end if;
  if p_source is null or p_source not in
     ('banner', 'account', 'checkout', 'contact_form', 'email_link') then
    raise exception 'record_consent: unknown source' using errcode = '22023';
  end if;
  if p_customer_id is not null and not exists (
    select 1 from customers where id = p_customer_id and status = 'active'
  ) then
    raise exception 'record_consent: unknown or erased customer' using errcode = '22023';
  end if;
  if p_site_id is not null and not exists (select 1 from sites where id = p_site_id) then
    raise exception 'record_consent: unknown site' using errcode = '22023';
  end if;
  if p_text_version is not null
     and (char_length(p_text_version) not between 1 and 64 or p_text_version ~ '[[:cntrl:]]') then
    raise exception 'record_consent: invalid text_version' using errcode = '22023';
  end if;
  if p_document_id is not null then
    select checksum into v_checksum
      from legal_documents
      where id = p_document_id and status in ('published', 'retired');
    if v_checksum is null then
      raise exception 'record_consent: document is not published' using errcode = '22023';
    end if;
  end if;

  insert into consents (
    customer_id, visitor_id, purpose, granted, document_id, checksum,
    text_version, source, site_id, region, locale
  ) values (
    p_customer_id, p_visitor_id, p_purpose, p_granted, p_document_id, v_checksum,
    p_text_version, p_source, p_site_id, p_region, p_locale
  ) returning id into v_id;

  return v_id;
end;
$$;

revoke execute on function record_consent(text, boolean, text, uuid, uuid, uuid, uuid, text, text, text)
  from public;
