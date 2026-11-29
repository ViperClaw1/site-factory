-- Part A, step 1b: sites in the Directus database. There the table `sites`
-- already exists (Directus collection: id, slug, domain, name, theme,
-- created_at, updated_at), so `create table if not exists sites` in step 1
-- changes nothing. This step adds the columns of the part A definition that
-- Directus does not have, with the same types, defaults and constraints.
-- Columns Directus owns (domain NOT NULL, theme json) are not touched.
-- On a fresh database step 1 has created every column and this is a no-op.
-- Plain SQL, re-runnable.

alter table sites add column if not exists status text not null default 'closed';
alter table sites drop constraint if exists sites_status_check;
alter table sites add constraint sites_status_check
  check (status in ('closed', 'public'));

alter table sites add column if not exists legal_entity_id uuid references legal_entities (id);
alter table sites add column if not exists payments_enabled boolean not null default false;
-- default_locale references languages. Rows already in Directus get 'en', so
-- the row 'en' must exist before the column does; seed.sql reconciles it later.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'sites' and column_name = 'default_locale'
  ) then
    insert into languages (code, tag, sort, rtl) values ('en', 'en', 1, false)
      on conflict (code) do nothing;
    alter table sites add column default_locale text not null default 'en'
      references languages (code);
  end if;
end
$$;

-- ISO codes of the sales countries (ADR-013), checked by the trigger below.
alter table sites add column if not exists markets char(2)[] not null default '{}';
alter table sites add column if not exists support_email text;
alter table sites add column if not exists social_links jsonb not null default '{}'::jsonb;
alter table sites drop constraint if exists sites_social_links_check;
alter table sites add constraint sites_social_links_check
  check (jsonb_typeof(social_links) = 'object');
alter table sites add column if not exists analytics_host text;

-- Slug format: only where no check on slug exists yet (a fresh database has
-- the one from step 1). NOT VALID: rows already in Directus are not rejected,
-- new and changed rows are checked.
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.sites'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) like '%slug%'
  ) then
    alter table sites add constraint sites_slug_format
      check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$') not valid;
  end if;
end
$$;

-- Trigger on markets (function from step 1); needs the column above.
drop trigger if exists sites_check_markets on sites;
create trigger sites_check_markets
  before insert or update of markets on sites
  for each row execute function sites_check_markets();

drop trigger if exists sites_set_updated_at on sites;
create trigger sites_set_updated_at
  before update on sites
  for each row execute function set_updated_at();
