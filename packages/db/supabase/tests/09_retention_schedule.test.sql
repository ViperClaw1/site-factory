-- pg_cron job of the retention sweep (Supabase only).
begin;
select no_plan();

select is((select count(*)::int from cron.job where jobname = 'erase-expired-inquiries'), 1,
  'exactly one job after the migration ran twice');
select is((select schedule from cron.job where jobname = 'erase-expired-inquiries'), '17 3 * * *',
  'daily at 03:17');
select is((select command from cron.job where jobname = 'erase-expired-inquiries'),
  'select public.run_inquiry_retention()', 'the job calls run_inquiry_retention');

select is(has_function_privilege('anon', 'run_inquiry_retention()', 'execute'), false, 'anon cannot execute it');
select is(has_function_privilege('authenticated', 'run_inquiry_retention()', 'execute'), false, 'authenticated cannot execute it');
select is(has_function_privilege('service_role', 'run_inquiry_retention()', 'execute'), false, 'service_role cannot execute it');

select lives_ok($$select run_inquiry_retention()$$, 'the function runs (as the owner)');

select * from finish();
rollback;
