CREATE OR REPLACE FUNCTION public.record_signin_session(_session_id uuid DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE session_key uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501';
  END IF;
  session_key := COALESCE(nullif(auth.jwt()->>'session_id', '')::uuid, _session_id);
  IF session_key IS NULL THEN
    RAISE EXCEPTION 'A valid sign-in session is required' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.plum_signin_sessions (session_id, user_id)
  VALUES (session_key, auth.uid())
  ON CONFLICT (session_id) DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.record_signin_session(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_signin_session(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.record_signin_session()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.record_signin_session(NULL::uuid);
$$;
REVOKE ALL ON FUNCTION public.record_signin_session() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_signin_session() TO authenticated;
COMMENT ON FUNCTION public.record_signin_session() IS 'DEPRECATED: compatibility wrapper; use record_signin_session(uuid) for restored sessions without a JWT session_id claim.';