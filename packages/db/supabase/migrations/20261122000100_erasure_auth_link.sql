-- Part A, step 5b: Supabase only. Execute rights of the erasure functions:
-- service_role only. Re-runnable, see step 4.

revoke all on function
  erase_inquiry_pii(uuid),
  erase_customer(uuid),
  erase_expired_inquiries(interval, timestamptz)
from public, anon, authenticated;

-- erase_inquiry_pii stays internal: only the two public entry points call it
-- (inside security definer), so service_role loses the default grant too.
revoke all on function erase_inquiry_pii(uuid) from service_role;

grant execute on function
  erase_customer(uuid),
  erase_expired_inquiries(interval, timestamptz)
to service_role;
