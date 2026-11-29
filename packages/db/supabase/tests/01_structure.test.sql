-- Structure of part A: tables, columns, seed, functions, forbidden types.
begin;
select no_plan();

select has_table(t, t || ' exists')
from unnest(array[
  'languages', 'countries', 'legal_entities', 'legal_documents', 'sites',
  'customers', 'customer_identities', 'consents', 'inquiries', 'outbox'
]) as t;

select has_view('consents_current', 'consents_current exists');

-- every table has created_at and updated_at
select is(
  (select count(*)::int from information_schema.tables t
    where t.table_schema = 'public' and t.table_type = 'BASE TABLE'
      and t.table_name in ('languages', 'countries', 'legal_entities', 'legal_documents',
        'sites', 'customers', 'customer_identities', 'consents', 'inquiries', 'outbox')
      and (select count(*) from information_schema.columns c
            where c.table_schema = 'public' and c.table_name = t.table_name
              and c.column_name in ('created_at', 'updated_at')) <> 2),
  0, 'every table has created_at and updated_at');

-- no money, no floats, no ip / user agent anywhere in part A
select is(
  (select count(*)::int from information_schema.columns
    where table_schema = 'public'
      and table_name in ('languages', 'countries', 'legal_entities', 'legal_documents',
        'sites', 'customers', 'customer_identities', 'consents', 'inquiries', 'outbox')
      and data_type in ('numeric', 'money', 'real', 'double precision')),
  0, 'no money or float columns in part A');

select is(
  (select count(*)::int from information_schema.columns
    where table_schema = 'public'
      and table_name in ('consents', 'inquiries')
      and (column_name ilike '%ip%addr%' or column_name = 'ip' or column_name ilike '%user_agent%')),
  0, 'no ip address or user agent columns in consents and inquiries');

-- seed
select is((select count(*)::int from languages), 19, '19 languages');
select is((select tag from languages where code = 'pt'), 'pt-BR', 'pt tag');
select is((select array_agg(code order by code) from languages where rtl), array['ar'], 'only ar is rtl');
select is((select count(*)::int from countries), 5, '5 countries');
select is((select count(*)::int from sites), 2, '2 sites');
select is(
  (select count(*)::int from sites where status = 'closed' and not payments_enabled),
  2, 'both sites closed, payments off');
select is((select count(*)::int from legal_entities), 0, 'legal_entities is empty');

-- status values are guarded by check constraints
select throws_ok(
  $$insert into sites (slug, name, status) values ('x-bad', 'X', 'open')$$,
  '23514', null, 'sites.status check');
select throws_ok(
  $$insert into customers (status) values ('banned')$$,
  '23514', null, 'customers.status check');
select throws_ok(
  $$insert into outbox (topic, aggregate_type, aggregate_id, attempts)
    values ('t', 'a', gen_random_uuid(), -1)$$,
  '23514', null, 'outbox.attempts check');

-- security definer functions: fixed search_path, no execute for public
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('submit_inquiry', 'record_consent')
      and p.prosecdef and p.proconfig @> array['search_path=public']),
  2, 'both functions are security definer with search_path = public');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('submit_inquiry', 'record_consent')
      and has_function_privilege('public', p.oid, 'execute')),
  0, 'public cannot execute the functions');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('submit_inquiry', 'record_consent')
      and has_function_privilege('service_role', p.oid, 'execute')),
  2, 'service_role can execute the functions');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('submit_inquiry', 'record_consent')
      and (has_function_privilege('anon', p.oid, 'execute')
        or has_function_privilege('authenticated', p.oid, 'execute'))),
  0, 'anon and authenticated cannot execute the functions');

select * from finish();
rollback;
