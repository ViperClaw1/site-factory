-- Part A, step 4: Supabase only. Link to auth.users, RLS, grants.
-- Needs the `auth` schema and the roles anon / authenticated of the
-- supabase/postgres image. Re-runnable.

-- service_role exists in Supabase; created only if it does not.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  end if;
end
$$;

-- customers.auth_user_id -> auth.users ---------------------------------

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'customers_auth_user_id_fkey'
  ) then
    alter table customers
      add constraint customers_auth_user_id_fkey
      foreign key (auth_user_id) references auth.users (id) on delete set null;
  end if;
end
$$;

-- Direct privileges ------------------------------------------------------
-- Supabase default privileges give anon/authenticated everything on new
-- tables and functions: take it all back, then grant what is meant.

revoke all on
  languages, countries, legal_entities, legal_documents, sites,
  customers, customer_identities, consents, consents_current,
  inquiries, outbox
from anon, authenticated;

revoke all on function
  submit_inquiry(uuid, text, text, text, text, text, text, text, uuid, jsonb, text, text),
  record_consent(text, boolean, text, uuid, uuid, uuid, uuid, text, text, text)
from public, anon, authenticated;

grant all on
  languages, countries, legal_entities, legal_documents, sites,
  customers, customer_identities, consents, consents_current,
  inquiries, outbox
to service_role;

grant execute on function
  submit_inquiry(uuid, text, text, text, text, text, text, text, uuid, jsonb, text, text),
  record_consent(text, boolean, text, uuid, uuid, uuid, uuid, text, text, text)
to service_role;

-- anon and authenticated read reference data and nothing else directly.
grant select on languages, countries, legal_entities, legal_documents, sites
  to anon, authenticated;
-- A customer reads his own rows.
grant select on customers, consents, consents_current to authenticated;

-- RLS ---------------------------------------------------------------------

alter table languages enable row level security;
alter table countries enable row level security;
alter table legal_entities enable row level security;
alter table legal_documents enable row level security;
alter table sites enable row level security;
alter table customers enable row level security;
alter table customer_identities enable row level security;
alter table consents enable row level security;
alter table inquiries enable row level security;
alter table outbox enable row level security;

-- customer_identities, inquiries, outbox: no policies = closed to
-- anon/authenticated; service_role bypasses RLS.

drop policy if exists "reference: read languages" on languages;
create policy "reference: read languages" on languages
  for select to anon, authenticated using (true);

drop policy if exists "reference: read countries" on countries;
create policy "reference: read countries" on countries
  for select to anon, authenticated using (true);

drop policy if exists "reference: read active legal entities" on legal_entities;
create policy "reference: read active legal entities" on legal_entities
  for select to anon, authenticated using (status = 'active');

drop policy if exists "reference: read published legal documents" on legal_documents;
create policy "reference: read published legal documents" on legal_documents
  for select to anon, authenticated using (status = 'published');

drop policy if exists "reference: read sites" on sites;
create policy "reference: read sites" on sites
  for select to anon, authenticated using (true);

drop policy if exists "customers can view their own row" on customers;
create policy "customers can view their own row" on customers
  for select to authenticated
  using (auth_user_id = (select auth.uid()));

drop policy if exists "customers can view their own consents" on consents;
create policy "customers can view their own consents" on consents
  for select to authenticated
  using (customer_id in (
    select id from customers where auth_user_id = (select auth.uid())
  ));
