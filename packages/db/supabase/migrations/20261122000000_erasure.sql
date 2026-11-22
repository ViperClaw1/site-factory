-- Part A, step 5: erasure of personal data (legal-framework.md, obligation 5:
-- by retention period and on request, ONE list of what belongs to the
-- subject, used by both paths). Plain SQL, re-runnable, see step 1.
--
-- The single list lives in two internal functions:
--   erase_inquiry_pii(inquiry)  - what an inquiry holds about a person;
--   erase_customer(customer)    - the customer row, identities, auth link,
--                                 plus every inquiry of that person.
-- erase_expired_inquiries() reuses erase_inquiry_pii(), so the two paths
-- cannot drift apart.
--
-- Kept on purpose: the rows themselves (an erased customer stays as a
-- tombstone with status = 'erased'), the consents journal (proof of what was
-- agreed and which text version; it holds no personal data besides the
-- customer id and a random cookie id, and it is append-only), outbox events
-- (ids only). Execute rights: step 5b (erasure_auth_link).

-- inquiries.erased_at -----------------------------------------------------
-- An erased inquiry from a visitor has neither customer_id nor email, so the
-- "way to reply" constraint must let an erased row through.

alter table inquiries add column if not exists erased_at timestamptz;

alter table inquiries drop constraint if exists inquiries_has_a_way_to_reply;
alter table inquiries add constraint inquiries_has_a_way_to_reply
  check (customer_id is not null or contact_email is not null or erased_at is not null);

alter table inquiries drop constraint if exists inquiries_erased_holds_no_contacts;
alter table inquiries add constraint inquiries_erased_holds_no_contacts
  check (erased_at is null or (
    contact_name is null and contact_email is null and subject is null
    and payload = '{}'::jsonb
  ));

-- erase_inquiry_pii ---------------------------------------------------------
-- Personal data of one inquiry: contact_name, contact_email, subject,
-- message (free text), payload (cart items and anything else typed in).
-- Not personal: kind, site_id, channel, campaign, locale, country_code,
-- status, timestamps; customer_id points at the tombstone row.
-- Returns true when something was erased, false when already erased or
-- unknown. Internal: nobody may execute it directly.

create or replace function erase_inquiry_pii(p_inquiry_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_found integer;
begin
  update inquiries
     set contact_name = null,
         contact_email = null,
         subject = null,
         message = '[erased]',
         payload = '{}'::jsonb,
         erased_at = now()
   where id = p_inquiry_id and erased_at is null;
  get diagnostics v_found = row_count;

  if v_found = 0 then
    return false;
  end if;

  insert into outbox (topic, aggregate_type, aggregate_id, payload)
  values (
    'inquiry.erased', 'inquiry', p_inquiry_id,
    jsonb_build_object('inquiry_id', p_inquiry_id)
  );
  return true;
end;
$$;

revoke execute on function erase_inquiry_pii(uuid) from public;

-- erase_customer --------------------------------------------------------------
-- On request. Idempotent: a second call erases nothing new and returns false.
-- Inquiries of the person: those with customer_id, and those left as a
-- visitor under an email that the customer verified (customer_identities).

create or replace function erase_customer(p_customer_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_emails text[];
  v_inquiry uuid;
  v_new boolean := false;
begin
  select status into v_status from customers where id = p_customer_id for update;
  if not found then
    raise exception 'erase_customer: unknown customer' using errcode = '22023';
  end if;

  select coalesce(array_agg(value), '{}') into v_emails
    from customer_identities
    where customer_id = p_customer_id and kind = 'email';

  delete from customer_identities where customer_id = p_customer_id;

  for v_inquiry in
    select id from inquiries
     where erased_at is null
       and (customer_id = p_customer_id or contact_email = any (v_emails))
  loop
    perform erase_inquiry_pii(v_inquiry);
  end loop;

  if v_status = 'active' then
    update customers
       set status = 'erased', erased_at = now(), auth_user_id = null
     where id = p_customer_id;
    insert into outbox (topic, aggregate_type, aggregate_id, payload)
    values (
      'customer.erased', 'customer', p_customer_id,
      jsonb_build_object('customer_id', p_customer_id)
    );
    v_new := true;
  end if;

  return v_new;
end;
$$;

revoke execute on function erase_customer(uuid) from public;

-- erase_expired_inquiries -------------------------------------------------------
-- By retention period. The period is a field of the country profile
-- (legal-framework.md): countries.content_retention_days, looked up by
-- inquiries.country_code. No value lives in code, not even a default.
-- NULL = not decided yet: such inquiries are NOT erased automatically and are
-- counted in without_retention (no country_code, or a country with NULL), so
-- the scheduled job can log them.
-- Returns (erased, without_retention).

alter table countries add column if not exists content_retention_days integer;

alter table countries drop constraint if exists countries_content_retention_days_positive;
alter table countries add constraint countries_content_retention_days_positive
  check (content_retention_days > 0);

drop function if exists erase_expired_inquiries(interval, timestamptz);

create or replace function erase_expired_inquiries(
  p_now timestamptz default now()
) returns table (erased integer, without_retention integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inquiry uuid;
  v_count integer := 0;
  v_without integer;
begin
  if p_now is null then
    raise exception 'erase_expired_inquiries: now is required' using errcode = '22023';
  end if;

  for v_inquiry in
    select i.id
      from inquiries i
      join countries c on c.code = i.country_code
     where i.erased_at is null
       and c.content_retention_days is not null
       and i.created_at < p_now - make_interval(days => c.content_retention_days)
  loop
    if erase_inquiry_pii(v_inquiry) then
      v_count := v_count + 1;
    end if;
  end loop;

  select count(*)::integer into v_without
    from inquiries i
    left join countries c on c.code = i.country_code
   where i.erased_at is null and c.content_retention_days is null;

  return query select v_count, v_without;
end;
$$;

revoke execute on function erase_expired_inquiries(timestamptz) from public;
