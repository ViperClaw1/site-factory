-- submit_inquiry: validation, atomicity with outbox.
begin;
select no_plan();

create temp table _site as select id from sites where slug = 'path-marketplace';

select throws_ok(
  format($$select submit_inquiry(%L, 'contact', '   ', 'N', 'n@example.com')$$, (select id from _site)),
  '22023', null, 'empty message is rejected');
select throws_ok(
  format($$select submit_inquiry(%L, 'complaint', 'hi', 'N', 'n@example.com')$$, (select id from _site)),
  '22023', null, 'unknown kind is rejected');
select throws_ok(
  $$select submit_inquiry(gen_random_uuid(), 'contact', 'hi', 'N', 'n@example.com')$$,
  '22023', null, 'unknown site is rejected');
select throws_ok(
  format($$select submit_inquiry(%L, 'contact', 'hi')$$, (select id from _site)),
  '23514', null, 'no way to reply (no email, no customer) is rejected');

select is((select count(*)::int from inquiries), 0, 'rejected calls left no inquiry');
select is((select count(*)::int from outbox), 0, 'rejected calls left no outbox event');

create temp table _res as
  select submit_inquiry((select id from _site), 'quote', 'How much?', 'Nina', ' Nina@Example.com ',
    'Price', 'web', 'spring', null, '{"items":[1]}'::jsonb, 'en', 'US') as id;

select is((select count(*)::int from inquiries), 1, 'exactly one inquiry');
select is(
  (select count(*)::int from outbox where topic = 'inquiry.created'
     and aggregate_id = (select id from _res)
     and (payload ->> 'inquiry_id')::uuid = (select id from _res)),
  1, 'exactly one inquiry.created event with the inquiry id');
select is((select count(*)::int from outbox), 1, 'no other outbox events');
select is((select contact_email from inquiries), 'nina@example.com', 'email is normalised');
select is((select status from inquiries), 'new', 'status starts as new');
select throws_ok(
  $$update inquiries set status = 'done'$$,
  '23514', null, 'inquiries.status check');
select is(
  (select count(*)::int from outbox where payload::text ilike '%nina%'),
  0, 'outbox payload carries no personal data');

select * from finish();
rollback;
