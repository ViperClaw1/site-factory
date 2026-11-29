-- record_consents: a decision set is written in one transaction.
begin;
select plan(16);

create temp table _ok as
select record_consents(
  '[{"purpose":"analytics","granted":true},
    {"purpose":"personalization","granted":false},
    {"purpose":"marketing_email","granted":true}]'::jsonb,
  'banner', null, '00000000-0000-0000-0000-0000000000c1',
  null, null, 'ru', '2026-11-v1') as ids;

select is(cardinality((select ids from _ok)), 3, 'three ids returned');
select is((select count(*)::int from consents
  where visitor_id = '00000000-0000-0000-0000-0000000000c1'), 3, 'three rows written');
select is((select count(*)::int from consents
  where id = any (array(select unnest(ids) from _ok)) and text_version = '2026-11-v1' and locale = 'ru'
    and source = 'banner'), 3, 'shared fields reach every row');

select throws_ok(
  $$select record_consents(
    '[{"purpose":"analytics","granted":true},{"purpose":"nope","granted":true}]'::jsonb,
    'banner', null, '00000000-0000-0000-0000-0000000000c2')$$,
  '22023', 'record_consent: unknown purpose', 'unknown purpose in the second element is rejected');
select is((select count(*)::int from consents
  where visitor_id = '00000000-0000-0000-0000-0000000000c2'), 0, 'no rows after a failed set');

select throws_ok(
  $$select record_consents(
    '[{"purpose":"analytics","granted":true},{"purpose":"analytics","granted":false}]'::jsonb,
    'banner', null, '00000000-0000-0000-0000-0000000000c3')$$,
  '22023', 'record_consents: duplicate purpose', 'duplicate purpose is rejected');
select is((select count(*)::int from consents
  where visitor_id = '00000000-0000-0000-0000-0000000000c3'), 0, 'no rows after a duplicate');

select throws_ok(
  $$select record_consents('[]'::jsonb, 'banner', null, gen_random_uuid())$$,
  '22023', 'record_consents: decisions must not be empty', 'empty array is rejected');
select throws_ok(
  $$select record_consents('{"purpose":"analytics","granted":true}'::jsonb, 'banner', null, gen_random_uuid())$$,
  '22023', 'record_consents: decisions must be a json array', 'a non-array is rejected');
select throws_ok(
  $$select record_consents(
    '[{"purpose":"analytics","granted":true},{"purpose":"marketing_email","granted":true},
      {"purpose":"marketing_sms","granted":true},{"purpose":"personalization","granted":true},
      {"purpose":"analytics","granted":true}]'::jsonb,
    'banner', null, gen_random_uuid())$$,
  '22023', 'record_consents: at most 4 decisions', 'more than 4 elements are rejected');

select is((select prosecdef from pg_proc
  where oid = 'record_consents(jsonb, text, uuid, uuid, uuid, text, text, text, uuid)'::regprocedure),
  true, 'security definer');
select is((select proconfig from pg_proc
  where oid = 'record_consents(jsonb, text, uuid, uuid, uuid, text, text, text, uuid)'::regprocedure),
  array['search_path=public'], 'search_path = public');

select is(has_function_privilege('anon',
  'record_consents(jsonb, text, uuid, uuid, uuid, text, text, text, uuid)', 'execute'), false,
  'anon does not execute');
select is(has_function_privilege('authenticated',
  'record_consents(jsonb, text, uuid, uuid, uuid, text, text, text, uuid)', 'execute'), false,
  'authenticated does not execute');
select is(has_function_privilege('service_role',
  'record_consents(jsonb, text, uuid, uuid, uuid, text, text, text, uuid)', 'execute'), true,
  'service_role executes');
select is(has_function_privilege('postgres',
  'record_consents(jsonb, text, uuid, uuid, uuid, text, text, text, uuid)', 'execute'), true,
  'the owner can still execute');

select * from finish();
rollback;
