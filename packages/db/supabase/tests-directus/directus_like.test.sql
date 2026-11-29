-- The plain migrations on a database that already has Directus's `sites`.
begin;
select no_plan();

select is((select count(*)::int from information_schema.columns
  where table_schema = 'public' and table_name = 'sites'
    and column_name in ('status', 'legal_entity_id', 'payments_enabled', 'default_locale',
      'markets', 'support_email', 'social_links', 'analytics_host')), 8,
  'the eight columns were added to the Directus table');
select is((select domain from sites where slug = 'path-marketplace'), 'path.example',
  'the Directus row keeps its domain');
select is((select status from sites where slug = 'path-marketplace'), 'closed',
  'the Directus row got status = closed');
select is((select payments_enabled from sites where slug = 'path-marketplace'), false,
  'the Directus row got payments_enabled = false');
select is((select count(*)::int from sites), 1,
  'seed created no site without a domain (edu-marketplace is not inserted)');
select is((select data_type from information_schema.columns
  where table_schema = 'public' and table_name = 'sites' and column_name = 'domain'),
  'character varying', 'Directus column domain is untouched');
select is((select is_nullable from information_schema.columns
  where table_schema = 'public' and table_name = 'sites' and column_name = 'domain'),
  'NO', 'Directus column domain is still NOT NULL');
select is((select data_type from information_schema.columns
  where table_schema = 'public' and table_name = 'sites' and column_name = 'theme'),
  'json', 'Directus column theme is still json');
select is((select count(*)::int from pg_trigger
  where tgrelid = 'public.sites'::regclass
    and tgname in ('sites_check_markets', 'sites_set_updated_at')), 2,
  'both triggers exist on sites');
select throws_ok($$update sites set markets = '{ZZ}' where slug = 'path-marketplace'$$,
  '23503', null, 'markets trigger works on the Directus table');
select throws_ok($$update sites set status = 'open' where slug = 'path-marketplace'$$,
  '23514', null, 'status check works');
select throws_ok($$insert into sites (slug, domain, name) values ('Bad Slug', 'bad.example', 'Bad')$$,
  '23514', null, 'slug format check works for new rows');

create temp table _res as
  select submit_inquiry((select id from sites where slug = 'path-marketplace'),
    'contact', 'Hello', 'Ann', 'ann@example.com') as id;
select is((select count(*)::int from inquiries where id = (select id from _res)), 1,
  'submit_inquiry works with a Directus site id');
select is((select count(*)::int from outbox where aggregate_id = (select id from _res)), 1,
  'and wrote its outbox event');
select is((select erased from erase_expired_inquiries()), 0, 'erase_expired_inquiries runs');
select lives_ok($$select record_consent('analytics', true, 'banner', null, gen_random_uuid(),
  null, (select id from sites where slug = 'path-marketplace'), null, null, 'v1')$$,
  'record_consent works with a Directus site id');

select * from finish();
rollback;
