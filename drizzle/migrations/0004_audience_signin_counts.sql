CREATE TABLE public.plum_signin_sessions (
  session_id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  signed_in_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.plum_signin_sessions TO authenticated;
GRANT ALL ON public.plum_signin_sessions TO service_role;
ALTER TABLE public.plum_signin_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Administrators read sign-in sessions" ON public.plum_signin_sessions FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE FUNCTION public.record_signin_session() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE session_key uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501'; END IF;
  session_key := nullif(auth.jwt()->>'session_id', '')::uuid;
  IF session_key IS NULL THEN RAISE EXCEPTION 'A valid sign-in session is required' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.plum_signin_sessions (session_id, user_id) VALUES (session_key, auth.uid()) ON CONFLICT (session_id) DO NOTHING;
END; $$;
REVOKE ALL ON FUNCTION public.record_signin_session() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_signin_session() TO authenticated;
CREATE OR REPLACE FUNCTION public.get_admin_analytics() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501'; END IF;
  RETURN jsonb_build_object(
    'plays', (SELECT coalesce(sum(views), 0) FROM public.titles),
    'signins', (SELECT count(*) FROM public.plum_signin_sessions),
    'publishedChannels', (SELECT count(*) FROM public.channels WHERE is_published)
  );
END; $$;
REVOKE ALL ON FUNCTION public.get_admin_analytics() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_analytics() TO authenticated;