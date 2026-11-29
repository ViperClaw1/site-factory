-- consents.text_version and record_consent(..., p_text_version).
begin;
select no_plan();

create temp table _c as
select
  record_consent('analytics', true, 'banner', null, '00000000-0000-0000-0000-0000000000b1',
    null, null, null, null, '2026-11-v1') as with_version,
  record_consent('marketing_email', true, 'banner', null, '00000000-0000-0000-0000-0000000000b1') as without_version;

select is((select text_version from consents where id = (select with_version from _c)),
  '2026-11-v1', 'text_version is stored');
select is((select text_version from consents where id = (select without_version from _c)),
  null, 'without p_text_version it is null');
select is((select text_version from consents_current
  where subject_id = '00000000-0000-0000-0000-0000000000b1' and purpose = 'analytics'),
  '2026-11-v1', 'consents_current exposes text_version');

select lives_ok(
  $$select record_consent('analytics', true, 'banner', null, gen_random_uuid(), null, null, null, null, repeat('a', 64))$$,
  '64 characters are accepted');
select throws_ok(
  $$select record_consent('analytics', true, 'banner', null, gen_random_uuid(), null, null, null, null, repeat('a', 65))$$,
  '22023', 'record_consent: invalid text_version', 'longer than 64 is rejected');
select throws_ok(
  $$select record_consent('analytics', true, 'banner', null, gen_random_uuid(), null, null, null, null, '')$$,
  '22023', 'record_consent: invalid text_version', 'empty string is rejected');
select throws_ok(
  $$select record_consent('analytics', true, 'banner', null, gen_random_uuid(), null, null, null, null, 'v1' || chr(7))$$,
  '22023', 'record_consent: invalid text_version', 'a control character is rejected');
select throws_ok(
  $$select record_consent('analytics', true, 'banner', null, gen_random_uuid(), null, null, null, null, 'v1' || chr(10) || 'x')$$,
  '22023', 'record_consent: invalid text_version', 'a line break is rejected');

select throws_ok(
  $$insert into consents (visitor_id, purpose, granted, source, text_version)
    values (gen_random_uuid(), 'analytics', true, 'banner', repeat('a', 65))$$,
  '23514', null, 'the table check rejects longer than 64');
select throws_ok(
  $$insert into consents (visitor_id, purpose, granted, source, text_version)
    values (gen_random_uuid(), 'analytics', true, 'banner', 'v' || chr(7))$$,
  '23514', null, 'the table check rejects a control character');

select is(to_regprocedure('record_consent(text, boolean, text, uuid, uuid, uuid, uuid, text, text)') is null, true,
  'the previous signature is gone');
select is(has_function_privilege('service_role',
  'record_consent(text, boolean, text, uuid, uuid, uuid, uuid, text, text, text)', 'execute'), true,
  'service_role executes the new signature');
select is(has_function_privilege('anon',
  'record_consent(text, boolean, text, uuid, uuid, uuid, uuid, text, text, text)', 'execute'), false,
  'anon does not execute the new signature');
select is(has_function_privilege('authenticated',
  'record_consent(text, boolean, text, uuid, uuid, uuid, uuid, text, text, text)', 'execute'), false,
  'authenticated does not execute the new signature');

select * from finish();
rollback;
