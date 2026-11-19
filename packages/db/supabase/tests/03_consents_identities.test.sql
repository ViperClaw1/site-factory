-- consents (append-only), consents_current, record_consent, customer_identities.
begin;
select no_plan();

insert into customers (id) values ('00000000-0000-0000-0000-0000000000c1');
insert into legal_entities (id, legal_name, short_name, country_code)
values ('00000000-0000-0000-0000-0000000000e1', 'Test LLC', 'Test', 'US');
insert into legal_documents (id, kind, legal_entity_id, locale, title, body, status, approved_at)
values ('00000000-0000-0000-0000-0000000000d1', 'consent_to_processing',
  '00000000-0000-0000-0000-0000000000e1', 'en', 'Consent', 'consent text', 'published', now());

-- consents: subject is required
select throws_ok(
  $$insert into consents (purpose, granted, source) values ('analytics', true, 'banner')$$,
  '23514', null, 'consent without customer_id and visitor_id is rejected');
select throws_ok(
  $$insert into consents (visitor_id, purpose, granted, source)
    values (gen_random_uuid(), 'tracking', true, 'banner')$$,
  '23514', null, 'unknown purpose is rejected');
select throws_ok(
  $$insert into consents (visitor_id, purpose, granted, source, checksum)
    values (gen_random_uuid(), 'analytics', true, 'banner', 'abc')$$,
  '23514', null, 'checksum without document is rejected');

-- record_consent
select ok(
  record_consent('analytics', true, 'banner', null, '00000000-0000-0000-0000-0000000000a1',
    '00000000-0000-0000-0000-0000000000d1') is not null,
  'record_consent returns an id');
select is(
  (select checksum from consents where visitor_id = '00000000-0000-0000-0000-0000000000a1'),
  encode(sha256(convert_to('consent text', 'UTF8')), 'hex'),
  'record_consent copies the document checksum');
select throws_ok(
  $$select record_consent('analytics', true, 'banner')$$,
  '22023', null, 'record_consent without a subject is rejected');
select throws_ok(
  $$select record_consent('analytics', true, 'banner', null, gen_random_uuid(), gen_random_uuid())$$,
  '22023', null, 'record_consent with an unknown document is rejected');

-- withdrawal is a new row; consents_current shows the latest
select record_consent('analytics', false, 'banner', null, '00000000-0000-0000-0000-0000000000a1');
select is(
  (select count(*)::int from consents where visitor_id = '00000000-0000-0000-0000-0000000000a1'),
  2, 'both decisions are kept');
select is(
  (select granted from consents_current
    where visitor_id = '00000000-0000-0000-0000-0000000000a1' and purpose = 'analytics'),
  false, 'consents_current shows the withdrawal');
select record_consent('marketing_email', true, 'account', '00000000-0000-0000-0000-0000000000c1');
select is(
  (select count(*)::int from consents_current
    where customer_id = '00000000-0000-0000-0000-0000000000c1'),
  1, 'consents_current has one row per subject and purpose');

-- append-only
select throws_ok(
  $$update consents set granted = true$$,
  '23001', null, 'update of consents is rejected');
select throws_ok(
  $$delete from consents$$,
  '23001', null, 'delete from consents is rejected');
select throws_ok(
  $$truncate consents$$,
  '23001', null, 'truncate of consents is rejected');

-- customer_identities
insert into customer_identities (customer_id, kind, value, verified_at)
values ('00000000-0000-0000-0000-0000000000c1', 'email', 'a@example.com', now());
select throws_ok(
  $$insert into customer_identities (customer_id, kind, value, verified_at)
    values ('00000000-0000-0000-0000-0000000000c1', 'email', 'a@example.com', now())$$,
  '23505', null, 'the same (kind, value) twice is rejected');
select throws_ok(
  $$insert into customers (id) values ('00000000-0000-0000-0000-0000000000c2');
    insert into customer_identities (customer_id, kind, value, verified_at)
    values ('00000000-0000-0000-0000-0000000000c2', 'email', 'a@example.com', now())$$,
  '23505', null, 'the same identity for another customer is rejected');
select throws_ok(
  $$insert into customer_identities (customer_id, kind, value)
    values ('00000000-0000-0000-0000-0000000000c1', 'phone', '+15550100')$$,
  '23502', null, 'an unverified identity (no verified_at) is rejected');
select throws_ok(
  $$insert into customer_identities (customer_id, kind, value, verified_at)
    values ('00000000-0000-0000-0000-0000000000c1', 'email', 'Mixed@Example.com', now())$$,
  '23514', null, 'a non-normalised email is rejected');

select * from finish();
rollback;
