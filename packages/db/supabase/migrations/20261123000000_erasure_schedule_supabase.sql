-- Part A, step 5c: Supabase only. Daily erasure of expired inquiries by
-- pg_cron. Re-runnable: cron.schedule() with a job name replaces the job of
-- that name, so a second run leaves exactly one job.
--
-- pg_cron is a fixed-schema extension (it lives in pg_catalog and creates the
-- `cron` schema); the postgres role of the supabase/postgres image may create
-- it. The job runs in the database named by cron.database_name.

create extension if not exists pg_cron;

-- run_inquiry_retention: what the job calls. Logs the counters; the
-- without_retention counter shows inquiries that no period applies to.
create or replace function run_inquiry_retention()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_erased integer;
  v_by_fallback integer;
  v_without integer;
begin
  select e.erased, e.erased_by_fallback, e.without_retention
    into v_erased, v_by_fallback, v_without
    from erase_expired_inquiries() e;
  raise log 'inquiry retention: erased=%, erased_by_fallback=%, without_retention=%',
    v_erased, v_by_fallback, v_without;
end;
$$;

revoke execute on function run_inquiry_retention() from public, anon, authenticated, service_role;

select cron.schedule(
  'erase-expired-inquiries',
  '17 3 * * *',
  $$select public.run_inquiry_retention()$$
);
