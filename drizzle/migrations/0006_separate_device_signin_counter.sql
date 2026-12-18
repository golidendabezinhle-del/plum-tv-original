ALTER FUNCTION public.record_signin_session(uuid) RENAME TO record_signin_session_v2;

CREATE OR REPLACE FUNCTION public.record_signin_session()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.record_signin_session_v2(NULL::uuid);
$$;
REVOKE ALL ON FUNCTION public.record_signin_session() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_signin_session() TO authenticated;
COMMENT ON FUNCTION public.record_signin_session() IS 'DEPRECATED: compatibility wrapper; use record_signin_session_v2(uuid) for restored sessions without a JWT session_id claim.';

REVOKE ALL ON FUNCTION public.record_signin_session_v2(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_signin_session_v2(uuid) TO authenticated;