-- Erasure: on request (erase_customer) and by period (erase_expired_inquiries).
begin;
select no_plan();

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

insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000f1');
insert into customers (id, auth_user_id, country_code, default_locale) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000f1', 'US', 'en'),
  ('00000000-0000-0000-0000-0000000000c2', null, 'US', 'en');
insert into customer_identities (customer_id, kind, value, verified_at) values
  ('00000000-0000-0000-0000-0000000000c1', 'email', 'a@example.com', now()),
  ('00000000-0000-0000-0000-0000000000c1', 'phone', '+10000000001', now()),
  ('00000000-0000-0000-0000-0000000000c2', 'email', 'b@example.com', now());

select record_consent('marketing_email', true, 'account', '00000000-0000-0000-0000-0000000000c1');
select record_consent('marketing_email', true, 'account', '00000000-0000-0000-0000-0000000000c2');

-- i1: inquiry of customer c1; i2: visitor under c1's verified email;
-- i3: other visitor; i4: customer c2
create temp table _inq as
select
  submit_inquiry((select id from _site), 'quote', 'text one', 'Ann', 'a@example.com', 'Subj',
    'web', 'spring', '00000000-0000-0000-0000-0000000000c1', '{"items":[1]}'::jsonb, 'en', 'US') as i1,
  submit_inquiry((select id from _site), 'contact', 'text two', 'Ann A', 'a@example.com') as i2,
  submit_inquiry((select id from _site), 'contact', 'text three', 'Xan', 'x@example.com',
    null, 'web', 'spring', null, '{"items":[3]}'::jsonb) as i3,
  submit_inquiry((select id from _site), 'contact', 'text four', 'Bob', 'b@example.com',
    null, null, null, '00000000-0000-0000-0000-0000000000c2') as i4;

-- on request -----------------------------------------------------------------
select is(erase_customer('00000000-0000-0000-0000-0000000000c1'), true, 'first erase_customer erases');

select is((select status from customers where id = '00000000-0000-0000-0000-0000000000c1'),
  'erased', 'customer is erased');
select ok((select erased_at is not null from customers where id = '00000000-0000-0000-0000-0000000000c1'),
  'customer has erased_at');
select is((select auth_user_id from customers where id = '00000000-0000-0000-0000-0000000000c1'),
  null, 'auth link is cut');
select is((select count(*)::int from customer_identities
  where customer_id = '00000000-0000-0000-0000-0000000000c1'), 0, 'identities are deleted');
select is((select count(*)::int from customer_identities
  where customer_id = '00000000-0000-0000-0000-0000000000c2'), 1, 'other identities stay');

select is(
  (select count(*)::int from inquiries
    where id in ((select i1 from _inq), (select i2 from _inq))
      and contact_name is null and contact_email is null and subject is null
      and message = '[erased]' and payload = '{}'::jsonb and erased_at is not null),
  2, 'inquiries of the customer (by id and by verified email) are anonymised');
select is(
  (select count(*)::int from inquiries
    where id in ((select i3 from _inq), (select i4 from _inq))
      and contact_email is not null and erased_at is null),
  2, 'inquiries of other people are untouched');
select is((select kind || '/' || coalesce(campaign, '-') || '/' || coalesce(country_code, '-')
  from inquiries where id = (select i1 from _inq)),
  'quote/spring/US', 'non-personal fields of an erased inquiry stay');

select is(
  (select count(*)::int from consents where customer_id = '00000000-0000-0000-0000-0000000000c1'),
  1, 'consent journal is kept');

select is(erase_customer('00000000-0000-0000-0000-0000000000c1'), false,
  'second erase_customer is a no-op');
select is((select count(*)::int from outbox where topic = 'customer.erased'), 1,
  'one customer.erased event');
select is((select count(*)::int from outbox where topic = 'inquiry.erased'), 2,
  'one inquiry.erased event per erased inquiry');
select is((select count(*)::int from outbox
  where topic like '%.erased' and payload::text ilike '%example.com%'), 0,
  'erasure events carry no personal data');

select throws_ok(
  $$select erase_customer(gen_random_uuid())$$,
  '22023', null, 'unknown customer is rejected');
select throws_ok(
  $$select submit_inquiry((select id from _site), 'contact', 'hi', 'N', 'n@example.com',
    null, null, null, '00000000-0000-0000-0000-0000000000c1')$$,
  '22023', 'submit_inquiry: unknown or erased customer', 'submit_inquiry rejects an erased customer');
select throws_ok(
  $$select record_consent('analytics', true, 'account', '00000000-0000-0000-0000-0000000000c1')$$,
  '22023', 'record_consent: unknown or erased customer', 'record_consent rejects an erased customer');

-- by period ------------------------------------------------------------------
-- i3 (no country) and i4 (no country) and i7 (GB, NULL period) must never be
-- erased automatically; i5 (US, period set, old) is erased, i6 (US, recent) not.
-- The fallback period (profile_field_defaults, seeded) is covered by
-- 07_retention_fallback; here it is removed so that "no period" means no period.
delete from profile_field_defaults where field = 'content_retention_days';
update countries set content_retention_days = 365 where code = 'US';
update countries set content_retention_days = null where code = 'GB';
create temp table _inq2 as
select
  submit_inquiry((select id from _site), 'contact', 'old us', 'Old', 'old@example.com',
    null, null, null, null, '{}'::jsonb, 'en', 'US') as i5,
  submit_inquiry((select id from _site), 'contact', 'new us', 'New', 'new@example.com',
    null, null, null, null, '{}'::jsonb, 'en', 'US') as i6,
  submit_inquiry((select id from _site), 'contact', 'gb', 'Gb', 'gb@example.com',
    null, null, null, null, '{}'::jsonb, 'en', 'GB') as i7;
update inquiries set created_at = now() - interval '400 days'
  where id in ((select i3 from _inq), (select i4 from _inq), (select i5 from _inq2), (select i7 from _inq2));
update inquiries set created_at = now() - interval '10 days' where id = (select i6 from _inq2);

select throws_ok($$select * from erase_expired_inquiries(null)$$, '22023', null, 'now is required');
select throws_ok($$update countries set content_retention_days = 0 where code = 'US'$$,
  '23514', null, 'content_retention_days must be positive');

select is((select erased from erase_expired_inquiries()), 1,
  'only the old inquiry of a country with a period is erased');
select is(
  (select count(*)::int from inquiries
    where id = (select i5 from _inq2) and contact_email is null and message = '[erased]'
      and payload = '{}'::jsonb and erased_at is not null),
  1, 'the old inquiry is anonymised');
select is(
  (select count(*)::int from inquiries
    where id = (select i6 from _inq2) and contact_email = 'new@example.com' and erased_at is null),
  1, 'the recent inquiry is untouched');
select is(
  (select count(*)::int from inquiries
    where id in ((select i3 from _inq), (select i4 from _inq), (select i7 from _inq2))
      and erased_at is null and contact_email is not null),
  3, 'old inquiries without a period (no country, NULL period) are not erased');
select is((select without_retention from erase_expired_inquiries()),
  (select count(*)::int from inquiries i left join countries c on c.code = i.country_code
    where i.erased_at is null and c.content_retention_days is null),
  'without_retention counts the unerased inquiries with no period');
select ok((select without_retention from erase_expired_inquiries()) >= 3,
  'without_retention includes the no-country and NULL-period inquiries');
select is((select erased from erase_expired_inquiries()), 0, 'second run erases nothing');
select is((select erased from erase_expired_inquiries(now() + interval '400 days')), 1,
  'p_now moves the cut-off');

-- rights ---------------------------------------------------------------------
select is(pg_temp.try_as('anon', $q$select erase_customer(gen_random_uuid())$q$),
  '42501', 'anon cannot execute erase_customer');
select is(pg_temp.try_as('authenticated', $q$select erase_customer(gen_random_uuid())$q$),
  '42501', 'authenticated cannot execute erase_customer');
select is(pg_temp.try_as('anon', $q$select erase_expired_inquiries(now())$q$),
  '42501', 'anon cannot execute erase_expired_inquiries');
select is(pg_temp.try_as('authenticated', $q$select erase_expired_inquiries(now())$q$),
  '42501', 'authenticated cannot execute erase_expired_inquiries');
select is(pg_temp.try_as('authenticated', $q$select erase_inquiry_pii(gen_random_uuid())$q$),
  '42501', 'authenticated cannot execute erase_inquiry_pii');
select is(pg_temp.try_as('service_role', $q$select erase_inquiry_pii(gen_random_uuid())$q$),
  '42501', 'service_role cannot execute the internal erase_inquiry_pii either');
select is(pg_temp.try_as('service_role', $q$select erase_expired_inquiries(now())$q$),
  'ok', 'service_role can execute erase_expired_inquiries');
select is(pg_temp.try_as('service_role', $q$select erase_customer('00000000-0000-0000-0000-0000000000c2')$q$),
  'ok', 'service_role can execute erase_customer');

select * from finish();
rollback;
