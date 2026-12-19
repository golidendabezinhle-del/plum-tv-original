-- Dedicated, unambiguous admin authorization for the PLUM owner.
CREATE OR REPLACE FUNCTION public.is_plum_owner_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM auth.users AS u
      JOIN public.user_roles AS ur ON ur.user_id = u.id
      WHERE u.id = auth.uid()
        AND lower(coalesce(u.email, '')) = 'sibandanondumiso10@gmail.com'
        AND u.email_confirmed_at IS NOT NULL
        AND ur.role::text = 'admin'
    );
$$;
REVOKE ALL ON FUNCTION public.is_plum_owner_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_plum_owner_admin() TO authenticated;

-- Permit either a short numeric PIN or a longer password for viewer phone accounts.
CREATE OR REPLACE FUNCTION public.viewer_authenticate(_phone text, _secret text, _signup boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  account public.viewer_accounts;
  token text;
BEGIN
  IF _phone IS NULL
     OR left(_phone, 1) <> '+' OR substring(_phone from 2) !~ '^[1-9][0-9]{7,14}$'
     OR _secret IS NULL
     OR NOT ((_secret ~ '^[0-9]{4,6}$') OR (length(_secret) >= 8 AND _secret !~ '^[0-9]+$'))
     OR octet_length(_secret) > 72 THEN
    RETURN jsonb_build_object('error', 'Use a valid phone number and either a 4–6 digit PIN or a password of at least 8 characters.');
  END IF;

  IF _signup THEN
    INSERT INTO public.viewer_accounts(phone, secret_hash)
    VALUES (_phone, extensions.crypt(_secret, extensions.gen_salt('bf', 10)))
    ON CONFLICT (phone) DO NOTHING
    RETURNING * INTO account;

    IF account.id IS NULL THEN
      RETURN jsonb_build_object('error', 'Unable to create this account. Try signing in or contact PLUM TV.');
    END IF;
  ELSE
    SELECT * INTO account FROM public.viewer_accounts WHERE phone = _phone;
    IF account.id IS NULL OR account.secret_hash <> extensions.crypt(_secret, account.secret_hash) THEN
      RETURN jsonb_build_object('error', 'Phone number or PIN/password is incorrect.');
    END IF;
  END IF;

  token := encode(extensions.gen_random_bytes(32), 'hex');
  INSERT INTO public.viewer_sessions(token_hash, viewer_id)
  VALUES (encode(extensions.digest(token, 'sha256'), 'hex'), account.id);
  RETURN jsonb_build_object('token', token, 'phone', account.phone);
END;
$$;
