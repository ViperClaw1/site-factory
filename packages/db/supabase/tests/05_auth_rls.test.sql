-- Step 4 (Supabase only): anon cannot write, authenticated sees only its own rows.
begin;
select no_plan();

-- Runs a statement as a role and returns 'ok' or the SQLSTATE. The role
-- switch lives inside the function so that pgTAP itself runs as the owner.
create function pg_temp.try_as(p_role text, p_sql text) returns text
language plpgsql as $$
begin
  execute format('set local role %I', p_role);
  execute p_sql;
  reset role;
  return 'ok';
exception when others then
  reset role;
  return sqlstate;
end;
$$;

create temp table _site as select id from sites where slug = 'path-marketplace';

select is(
  pg_temp.try_as('anon',
    format($q$insert into inquiries (kind, site_id, message, contact_email)
              values ('contact', %L, 'hi', 'a@example.com')$q$, (select id from _site))),
  '42501', 'anon cannot insert into inquiries');
select is(
  pg_temp.try_as('anon',
    $q$insert into consents (visitor_id, purpose, granted, source)
       values (gen_random_uuid(), 'analytics', true, 'banner')$q$),
  '42501', 'anon cannot insert into consents');
select is(
  pg_temp.try_as('authenticated',
    $q$insert into consents (visitor_id, purpose, granted, source)
       values (gen_random_uuid(), 'analytics', true, 'banner')$q$),
  '42501', 'authenticated cannot insert into consents');
select is(
  pg_temp.try_as('authenticated', $q$select count(*) from outbox$q$),
  '42501', 'authenticated cannot read outbox');
select is(
  pg_temp.try_as('anon', $q$select count(*) from customer_identities$q$),
  '42501', 'anon cannot read customer_identities');
select is(
  pg_temp.try_as('anon',
    $q$select submit_inquiry(gen_random_uuid(), 'contact', 'hi', 'n', 'n@example.com')$q$),
  '42501', 'anon cannot execute submit_inquiry');
select is(
  pg_temp.try_as('authenticated',
    $q$select record_consent('analytics', true, 'banner', null, gen_random_uuid())$q$),
  '42501', 'authenticated cannot execute record_consent');
select is(
  pg_temp.try_as('anon', $q$select count(*) from languages$q$),
  'ok', 'anon can read languages');

-- service_role can call the functions (it bypasses RLS)
select is(
  pg_temp.try_as('service_role',
    format($q$select submit_inquiry(%L, 'contact', 'hi', 'n', 'n@example.com')$q$, (select id from _site))),
  'ok', 'service_role can submit an inquiry');

-- two customers, two auth users
insert into auth.users (id) values
  ('00000000-0000-0000-0000-0000000000f1'),
  ('00000000-0000-0000-0000-0000000000f2');
insert into customers (id, auth_user_id) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000f1'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000f2');
insert into consents (customer_id, purpose, granted, source) values
  ('00000000-0000-0000-0000-0000000000c1', 'analytics', true, 'account'),
  ('00000000-0000-0000-0000-0000000000c2', 'analytics', true, 'account');

select throws_ok(
  $$insert into customers (auth_user_id) values (gen_random_uuid())$$,
  '23503', null, 'customers.auth_user_id must exist in auth.users');

create function pg_temp.count_as_user(p_uid uuid, p_sql text) returns bigint
language plpgsql as $$
declare n bigint;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  set local role authenticated;
  execute p_sql into n;
  reset role;
  return n;
end;
$$;

select is(
  pg_temp.count_as_user('00000000-0000-0000-0000-0000000000f1', 'select count(*) from customers'),
  1::bigint, 'a customer sees only his own customers row');
select is(
  pg_temp.count_as_user('00000000-0000-0000-0000-0000000000f1', 'select count(*) from consents'),
  1::bigint, 'a customer sees only his own consents');
select is(
  pg_temp.count_as_user('00000000-0000-0000-0000-0000000000f1', 'select count(*) from consents_current'),
  1::bigint, 'consents_current is filtered by RLS too');

select * from finish();
rollback;
