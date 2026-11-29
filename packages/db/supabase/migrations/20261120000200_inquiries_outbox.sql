-- Part A, step 3: inquiries and outbox, plus submit_inquiry (ADR-008).
-- Plain SQL, re-runnable, see step 1.
-- No IP address and no User-Agent are stored (concept 4.2, 4.3).

-- outbox --------------------------------------------------------------
-- Side effects go through here, never inline in a request. The handler
-- (CRM, email) is outside part A. Payloads carry ids, not personal data.

create table if not exists outbox (
  id uuid primary key default gen_random_uuid(),
  topic text not null check (btrim(topic) <> ''),
  aggregate_type text not null check (btrim(aggregate_type) <> ''),
  aggregate_id uuid not null,
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  available_at timestamptz not null default now(),
  attempts integer not null default 0 check (attempts >= 0),
  last_error text,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists outbox_pending_idx
  on outbox (available_at) where processed_at is null;

drop trigger if exists outbox_set_updated_at on outbox;
create trigger outbox_set_updated_at
  before update on outbox
  for each row execute function set_updated_at();

-- inquiries -----------------------------------------------------------
-- A request from a visitor that did not become an order. The contact
-- details live here: an email typed into a form is not verified, so it
-- does not go to customer_identities.

create table if not exists inquiries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('contact', 'quote', 'purchase_request')),
  site_id uuid not null references sites (id),
  channel text,
  campaign text,
  customer_id uuid references customers (id),
  contact_name text,
  contact_email text check (contact_email ~ '^[^@[:space:]]+@[^@[:space:]]+$'),
  subject text,
  message text not null check (btrim(message) <> '' and char_length(message) <= 10000),
  -- for purchase_request: the cart items
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  locale text references languages (code),
  country_code char(2) references countries (code),
  status text not null default 'new'
    check (status in ('new', 'in_progress', 'closed', 'spam')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint inquiries_has_a_way_to_reply
    check (customer_id is not null or contact_email is not null)
);

create index if not exists inquiries_site_status_idx
  on inquiries (site_id, status, created_at desc);
create index if not exists inquiries_customer_idx
  on inquiries (customer_id) where customer_id is not null;

drop trigger if exists inquiries_set_updated_at on inquiries;
create trigger inquiries_set_updated_at
  before update on inquiries
  for each row execute function set_updated_at();

-- submit_inquiry ------------------------------------------------------
-- The inquiry and the `inquiry.created` event are written by one function
-- call, so in one transaction. Validation comes first: a rejected call
-- leaves nothing behind. Execute rights: service_role only, granted in
-- step 4.

create or replace function submit_inquiry(
  p_site_id uuid,
  p_kind text,
  p_message text,
  p_contact_name text default null,
  p_contact_email text default null,
  p_subject text default null,
  p_channel text default null,
  p_campaign text default null,
  p_customer_id uuid default null,
  p_payload jsonb default '{}'::jsonb,
  p_locale text default null,
  p_country_code text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if p_message is null or btrim(p_message) = '' then
    raise exception 'submit_inquiry: message is empty' using errcode = '22023';
  end if;
  if p_kind is null or p_kind not in ('contact', 'quote', 'purchase_request') then
    raise exception 'submit_inquiry: unknown kind' using errcode = '22023';
  end if;
  if p_site_id is null or not exists (select 1 from sites where id = p_site_id) then
    raise exception 'submit_inquiry: unknown site' using errcode = '22023';
  end if;
  if p_customer_id is not null and not exists (
    select 1 from customers where id = p_customer_id and status = 'active'
  ) then
    raise exception 'submit_inquiry: unknown or erased customer' using errcode = '22023';
  end if;

  insert into inquiries (
    kind, site_id, channel, campaign, customer_id, contact_name, contact_email,
    subject, message, payload, locale, country_code
  ) values (
    p_kind, p_site_id, p_channel, p_campaign, p_customer_id, p_contact_name,
    lower(btrim(p_contact_email)), p_subject, p_message,
    coalesce(p_payload, '{}'::jsonb), p_locale, p_country_code
  ) returning id into v_id;

  insert into outbox (topic, aggregate_type, aggregate_id, payload)
  values (
    'inquiry.created', 'inquiry', v_id,
    jsonb_build_object('inquiry_id', v_id, 'site_id', p_site_id, 'kind', p_kind)
  );

  return v_id;
end;
$$;

revoke execute on function submit_inquiry(
  uuid, text, text, text, text, text, text, text, uuid, jsonb, text, text
) from public;
