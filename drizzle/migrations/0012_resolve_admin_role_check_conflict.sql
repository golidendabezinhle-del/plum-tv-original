ALTER FUNCTION public.has_role(uuid, text) RENAME TO has_role_text;
CREATE OR REPLACE FUNCTION public.has_role_text(_user_id uuid, _role text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role::text = _role); $$;
COMMENT ON FUNCTION public.has_role_text(uuid, text) IS 'Compatibility helper for existing policies; the unambiguous browser RPC is has_role(uuid, app_role).';
NOTIFY pgrst, 'reload schema';