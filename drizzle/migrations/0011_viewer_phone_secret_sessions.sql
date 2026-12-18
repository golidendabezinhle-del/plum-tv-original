CREATE TABLE public.viewer_accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 phone text NOT NULL UNIQUE,
 secret_hash text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.viewer_sessions (
 token_hash text PRIMARY KEY,
 viewer_id uuid NOT NULL REFERENCES public.viewer_accounts(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL DEFAULT now() + interval '30 days'
);
CREATE INDEX viewer_sessions_viewer_idx ON public.viewer_sessions(viewer_id);
GRANT ALL ON public.viewer_accounts, public.viewer_sessions TO service_role;
REVOKE ALL ON public.viewer_accounts, public.viewer_sessions FROM anon, authenticated;
ALTER TABLE public.viewer_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.viewer_sessions ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.viewer_authenticate(_phone text, _secret text, _signup boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE account public.viewer_accounts; token text;
BEGIN
 IF _phone IS NULL OR _phone !~ '^\+[1-9][0-9]{7,14}$' OR _secret IS NULL OR length(_secret) < 8 OR octet_length(_secret) > 72 OR _secret ~ '^[0-9]+$' THEN
  RETURN jsonb_build_object('error', 'Use a valid phone number and a secret of at least 8 characters, including a letter or symbol.');
 END IF;
 IF _signup THEN
  INSERT INTO public.viewer_accounts(phone, secret_hash) VALUES (_phone, extensions.crypt(_secret, extensions.gen_salt('bf', 10))) ON CONFLICT (phone) DO NOTHING RETURNING * INTO account;
  IF account.id IS NULL THEN RETURN jsonb_build_object('error', 'Unable to create this account. Try signing in or contact PLUM TV.'); END IF;
 ELSE
  SELECT * INTO account FROM public.viewer_accounts WHERE phone = _phone;
  IF account.id IS NULL OR account.secret_hash <> extensions.crypt(_secret, account.secret_hash) THEN
   RETURN jsonb_build_object('error', 'Phone number or secret is incorrect.');
  END IF;
 END IF;
 token := encode(extensions.gen_random_bytes(32), 'hex');
 INSERT INTO public.viewer_sessions(token_hash, viewer_id) VALUES (encode(extensions.digest(token, 'sha256'), 'hex'), account.id);
 RETURN jsonb_build_object('token', token, 'phone', account.phone);
END; $$;
CREATE FUNCTION public.viewer_session(_token text, _logout boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE phone_value text; hash_value text;
BEGIN
 IF _token IS NULL OR _token !~ '^[a-f0-9]{64}$' THEN RETURN NULL; END IF;
 hash_value := encode(extensions.digest(_token, 'sha256'), 'hex');
 IF _logout THEN DELETE FROM public.viewer_sessions WHERE token_hash = hash_value; RETURN NULL; END IF;
 SELECT a.phone INTO phone_value FROM public.viewer_sessions s JOIN public.viewer_accounts a ON a.id = s.viewer_id WHERE s.token_hash = hash_value AND s.expires_at > now();
 IF phone_value IS NULL THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('phone', phone_value);
END; $$;
REVOKE ALL ON FUNCTION public.viewer_authenticate(text,text,boolean), public.viewer_session(text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.viewer_authenticate(text,text,boolean), public.viewer_session(text,boolean) TO anon, authenticated;
COMMENT ON TABLE public.viewer_accounts IS 'Private viewer credentials, separate from administrator authentication. Phone ownership is not verified without SMS.';