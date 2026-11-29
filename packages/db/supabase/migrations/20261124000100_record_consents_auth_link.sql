-- Supabase only: the execute right of record_consents belongs to service_role
-- alone. Re-runnable.

revoke all on function record_consents(jsonb, text, uuid, uuid, uuid, text, text, text, uuid)
  from public, anon, authenticated;

grant execute on function record_consents(jsonb, text, uuid, uuid, uuid, text, text, text, uuid)
  to service_role;
