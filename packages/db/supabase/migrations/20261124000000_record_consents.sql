-- record_consents ------------------------------------------------------
-- Writes a whole set of decisions (one banner submit) in one call, hence one
-- transaction: if any element is rejected, nothing is stored. Validation of
-- each decision stays in record_consent. Nobody may execute it here;
-- service_role gets the right in the _auth_link migration.

create or replace function record_consents(
  p_decisions jsonb,
  p_source text,
  p_customer_id uuid default null,
  p_visitor_id uuid default null,
  p_site_id uuid default null,
  p_region text default null,
  p_locale text default null,
  p_text_version text default null,
  p_document_id uuid default null
) returns uuid[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_elem jsonb;
  v_ids uuid[] := '{}';
  v_purposes text[] := '{}';
  v_purpose text;
begin
  if p_decisions is null or jsonb_typeof(p_decisions) <> 'array' then
    raise exception 'record_consents: decisions must be a json array'
      using errcode = '22023';
  end if;
  if jsonb_array_length(p_decisions) = 0 then
    raise exception 'record_consents: decisions must not be empty'
      using errcode = '22023';
  end if;
  if jsonb_array_length(p_decisions) > 4 then
    raise exception 'record_consents: at most 4 decisions' using errcode = '22023';
  end if;

  for v_elem in select value from jsonb_array_elements(p_decisions) loop
    if jsonb_typeof(v_elem) <> 'object'
       or jsonb_typeof(v_elem -> 'purpose') is distinct from 'string'
       or jsonb_typeof(v_elem -> 'granted') is distinct from 'boolean' then
      raise exception 'record_consents: each decision needs a text purpose and a boolean granted'
        using errcode = '22023';
    end if;
    v_purpose := v_elem ->> 'purpose';
    if v_purpose = any (v_purposes) then
      raise exception 'record_consents: duplicate purpose' using errcode = '22023';
    end if;
    v_purposes := v_purposes || v_purpose;
  end loop;

  for v_elem in select value from jsonb_array_elements(p_decisions) loop
    v_ids := v_ids || record_consent(
      v_elem ->> 'purpose',
      (v_elem ->> 'granted')::boolean,
      p_source,
      p_customer_id,
      p_visitor_id,
      p_document_id,
      p_site_id,
      p_region,
      p_locale,
      p_text_version
    );
  end loop;

  return v_ids;
end;
$$;

revoke execute on function record_consents(jsonb, text, uuid, uuid, uuid, text, text, text, uuid)
  from public;
