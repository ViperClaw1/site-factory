-- Fallback retention period from profile_field_defaults, unlimited countries,
-- constraints. Runs on the seeded database (fallback row = 365).
begin;
select no_plan();

create temp table _site as select id from sites where slug = 'path-marketplace';

select is((select value from profile_field_defaults where field = 'content_retention_days'),
  '365', 'seed: fallback retention period is 365');
select is((select count(*)::int from countries where content_retention_days is not null), 0,
  'seed: no country has its own period');
select is((select count(*)::int from countries where content_retention_unlimited), 0,
  'seed: no country is unlimited');

-- a: US old, b: no country old, c: US recent, d: GB unlimited old,
-- e: CA own period 30 days, 40 days old, f: AU old, h: CA own period, 10 days old
update countries set content_retention_unlimited = true where code = 'GB';
update countries set content_retention_days = 30 where code = 'CA';

create temp table _i as
select
  submit_inquiry((select id from _site), 'contact', 'a', 'A', 'a@example.com', null, null, null, null, '{}'::jsonb, 'en', 'US') as a,
  submit_inquiry((select id from _site), 'contact', 'b', 'B', 'b@example.com') as b,
  submit_inquiry((select id from _site), 'contact', 'c', 'C', 'c@example.com', null, null, null, null, '{}'::jsonb, 'en', 'US') as c,
  submit_inquiry((select id from _site), 'contact', 'd', 'D', 'd@example.com', null, null, null, null, '{}'::jsonb, 'en', 'GB') as d,
  submit_inquiry((select id from _site), 'contact', 'e', 'E', 'e@example.com', null, null, null, null, '{}'::jsonb, 'en', 'CA') as e,
  submit_inquiry((select id from _site), 'contact', 'f', 'F', 'f@example.com', null, null, null, null, '{}'::jsonb, 'en', 'AU') as f,
  submit_inquiry((select id from _site), 'contact', 'h', 'H', 'h@example.com', null, null, null, null, '{}'::jsonb, 'en', 'CA') as h;
update inquiries set created_at = now() - interval '400 days'
  where id in ((select a from _i), (select b from _i), (select d from _i), (select f from _i));
update inquiries set created_at = now() - interval '10 days'
  where id in ((select c from _i), (select h from _i));
update inquiries set created_at = now() - interval '40 days' where id = (select e from _i);

select throws_ok($$select * from erase_expired_inquiries(null)$$, '22023', null, 'now is required');

create temp table _r1 as select * from erase_expired_inquiries();
select is((select erased from _r1), 4, 'erased: a, b, f by the fallback and e by its own period');
select is((select erased_by_fallback from _r1), 3, 'erased_by_fallback: a, b, f');
select is((select without_retention from _r1), 0, 'without_retention: 0 while the fallback exists');
select is(
  (select count(*)::int from inquiries
    where id in ((select a from _i), (select b from _i), (select e from _i), (select f from _i))
      and erased_at is not null and contact_email is null),
  4, 'the four expired inquiries are anonymised');
select is(
  (select count(*)::int from inquiries
    where id in ((select c from _i), (select d from _i), (select h from _i))
      and erased_at is null and contact_email is not null),
  3, 'recent inquiries and the old inquiry of an unlimited country are untouched');

select is((select erased from erase_expired_inquiries()), 0, 'second run erases nothing');
select is((select erased from erase_expired_inquiries(now() + interval '400 days')), 2,
  'p_now moves the cut-off: c and h are due, d (unlimited country) still is not');
select is((select count(*)::int from inquiries where id = (select d from _i) and erased_at is null), 1,
  'the unlimited country keeps its inquiry');

-- no fallback row: no period at all
create temp table _g as
select submit_inquiry((select id from _site), 'contact', 'g', 'G', 'g@example.com',
  null, null, null, null, '{}'::jsonb, 'en', 'US') as g,
  submit_inquiry((select id from _site), 'contact', 'k', 'K', 'k@example.com') as k;
update inquiries set created_at = now() - interval '4000 days'
  where id in ((select g from _g), (select k from _g));
delete from profile_field_defaults where field = 'content_retention_days';

create temp table _r2 as select * from erase_expired_inquiries();
select is((select erased from _r2), 0, 'no fallback row: nothing is erased for a country without a value');
select is((select erased_by_fallback from _r2), 0, 'no fallback row: erased_by_fallback is 0');
select is((select without_retention from _r2), 2,
  'no fallback row: g (US, null) and k (no country) are counted; d (unlimited) is not');
select is((select count(*)::int from inquiries
  where id in ((select g from _g), (select k from _g)) and erased_at is null), 2,
  'no fallback row: g and k are not erased');

-- fallback = unlimited
insert into profile_field_defaults (field, value, source) values
  ('content_retention_days', 'unlimited', 'test');
create temp table _r3 as select * from erase_expired_inquiries();
select is((select erased from _r3), 0, 'fallback unlimited: nothing is erased');
select is((select without_retention from _r3), 0, 'fallback unlimited: nothing is counted');
select is((select count(*)::int from inquiries
  where id in ((select g from _g), (select k from _g)) and erased_at is null), 2,
  'fallback unlimited: g and k stay');

-- fallback back to a number: the country own value still wins over it
update profile_field_defaults set value = '1' where field = 'content_retention_days';
update inquiries set created_at = now() - interval '5 days' where id = (select h from _i);
select is((select erased_by_fallback from erase_expired_inquiries()), 2,
  'fallback 1 day: g and k are erased by the fallback');

-- constraints -------------------------------------------------------------------
select throws_ok($$update countries set content_retention_unlimited = true, content_retention_days = 30
  where code = 'US'$$, '23514', null, 'unlimited and a number at once are rejected');
select throws_ok($$update countries set content_retention_days = 30 where code = 'GB'$$,
  '23514', null, 'a number on an unlimited country is rejected');
select throws_ok($$insert into profile_field_defaults (field, value, source) values ('unknown_field', '1', 's')$$,
  '23514', null, 'unknown field is rejected');
delete from profile_field_defaults where field = 'content_retention_days';
select throws_ok($$insert into profile_field_defaults (field, value, source) values ('content_retention_days', '0', 's')$$,
  '23514', null, 'value 0 is rejected');
select throws_ok($$insert into profile_field_defaults (field, value, source) values ('content_retention_days', 'abc', 's')$$,
  '23514', null, 'value abc is rejected');
select throws_ok($$insert into profile_field_defaults (field, value, source) values ('content_retention_days', '-5', 's')$$,
  '23514', null, 'negative value is rejected');
select throws_ok($$insert into profile_field_defaults (field, value, source) values ('content_retention_days', '1.5', 's')$$,
  '23514', null, 'fractional value is rejected');
select throws_ok($$insert into profile_field_defaults (field, value, source) values ('content_retention_days', '30', ' ')$$,
  '23514', null, 'empty source is rejected');
select lives_ok($$insert into profile_field_defaults (field, value, source) values ('content_retention_days', '30', 's')$$,
  'a valid number is accepted');
select lives_ok($$update profile_field_defaults set value = 'unlimited' where field = 'content_retention_days'$$,
  'unlimited is accepted');

-- rights --------------------------------------------------------------------------
select is(has_function_privilege('service_role', 'erase_expired_inquiries(timestamptz)', 'execute'), true,
  'service_role executes erase_expired_inquiries');
select is(has_function_privilege('anon', 'erase_expired_inquiries(timestamptz)', 'execute'), false,
  'anon does not execute erase_expired_inquiries');
select is(has_function_privilege('authenticated', 'erase_expired_inquiries(timestamptz)', 'execute'), false,
  'authenticated does not execute erase_expired_inquiries');
select is(has_table_privilege('anon', 'profile_field_defaults', 'select'), false,
  'anon cannot read profile_field_defaults');
select is(has_table_privilege('authenticated', 'profile_field_defaults', 'select'), false,
  'authenticated cannot read profile_field_defaults');
select is(has_table_privilege('service_role', 'profile_field_defaults', 'select'), true,
  'service_role can read profile_field_defaults');

select * from finish();
rollback;
