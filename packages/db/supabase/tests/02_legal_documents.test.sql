-- legal_documents: published rows are immutable, check constraints.
begin;
select no_plan();

insert into legal_entities (id, legal_name, short_name, country_code)
values ('00000000-0000-0000-0000-0000000000e1', 'Test LLC', 'Test', 'US');

insert into legal_documents (id, kind, legal_entity_id, jurisdiction, locale, version, title, body, status, approved_by, approved_at)
values ('00000000-0000-0000-0000-0000000000d1', 'privacy_policy',
  '00000000-0000-0000-0000-0000000000e1', 'US', 'en', 1, 'Privacy', 'text v1',
  'draft', 'lawyer', now());

select is(
  (select checksum from legal_documents where id = '00000000-0000-0000-0000-0000000000d1'),
  encode(sha256(convert_to('text v1', 'UTF8')), 'hex'),
  'checksum is sha256 of body');

-- a draft can still change, and the checksum follows
update legal_documents set body = 'text v1b'
  where id = '00000000-0000-0000-0000-0000000000d1';
select is(
  (select checksum from legal_documents where id = '00000000-0000-0000-0000-0000000000d1'),
  encode(sha256(convert_to('text v1b', 'UTF8')), 'hex'),
  'draft body change updates the checksum');

-- check: published needs entity and approved_at
select throws_ok(
  $$insert into legal_documents (kind, jurisdiction, locale, title, status, approved_at)
    values ('terms_of_use_and_sale', 'US', 'en', 'T', 'published', now())$$,
  '23514', null, 'published without legal_entity_id is rejected');
select throws_ok(
  $$insert into legal_documents (kind, legal_entity_id, jurisdiction, locale, title, status)
    values ('terms_of_use_and_sale', '00000000-0000-0000-0000-0000000000e1', 'US', 'en', 'T', 'published')$$,
  '23514', null, 'published without approved_at is rejected');
select throws_ok(
  $$insert into legal_documents (kind, locale, title, status, translation)
    values ('cookie_notice', 'de', 'T', 'approved', 'machine')$$,
  '23514', null, 'machine translation above draft is rejected');
select throws_ok(
  $$insert into legal_documents (kind, locale, title) values ('nonsense', 'en', 'T')$$,
  '23514', null, 'unknown kind is rejected');

-- unique version, including the nullable columns
insert into legal_documents (kind, locale, title) values ('disclaimer', 'en', 'D');
select throws_ok(
  $$insert into legal_documents (kind, locale, title) values ('disclaimer', 'en', 'D again')$$,
  '23505', null, 'same kind/entity/jurisdiction/locale/version twice is rejected (nulls included)');

-- publish
update legal_documents set status = 'published', published_at = now()
  where id = '00000000-0000-0000-0000-0000000000d1';
select is(
  (select status from legal_documents where id = '00000000-0000-0000-0000-0000000000d1'),
  'published', 'draft with entity and approval can be published');

select throws_ok(
  $$update legal_documents set body = 'changed' where id = '00000000-0000-0000-0000-0000000000d1'$$,
  '23001', null, 'editing a published document is rejected');
select throws_ok(
  $$update legal_documents set title = 'changed' where id = '00000000-0000-0000-0000-0000000000d1'$$,
  '23001', null, 'editing the title of a published document is rejected');
select throws_ok(
  $$update legal_documents set status = 'draft' where id = '00000000-0000-0000-0000-0000000000d1'$$,
  '23001', null, 'moving a published document back to draft is rejected');
select throws_ok(
  $$delete from legal_documents where id = '00000000-0000-0000-0000-0000000000d1'$$,
  '23001', null, 'deleting a published document is rejected');

-- retire is allowed
select lives_ok(
  $$update legal_documents set status = 'retired' where id = '00000000-0000-0000-0000-0000000000d1'$$,
  'published -> retired is allowed');
select throws_ok(
  $$update legal_documents set status = 'published' where id = '00000000-0000-0000-0000-0000000000d1'$$,
  '23001', null, 'a retired document cannot come back');

select * from finish();
rollback;
