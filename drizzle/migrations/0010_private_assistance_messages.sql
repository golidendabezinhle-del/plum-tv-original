-- The restored database does not currently have the app_role/user_roles
-- objects from the older catalogue schema. Preserve the existing admin
-- contract using the verified owner account in auth.users.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT _role = 'admin'
    AND _user_id IS NOT NULL
    AND _user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM auth.users AS u
      WHERE u.id = _user_id
        AND lower(coalesce(u.email, '')) = 'sibandanondumiso10@gmail.com'
        AND u.email_confirmed_at IS NOT NULL
    );
$$;
REVOKE ALL ON FUNCTION public.has_role(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, text) TO authenticated;

CREATE TABLE public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_name text NOT NULL CHECK (char_length(btrim(sender_name)) BETWEEN 1 AND 80),
  sender_contact text CHECK (sender_contact IS NULL OR char_length(sender_contact) <= 160),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 5 AND 3000),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'read', 'replied')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.support_messages FROM PUBLIC, anon, authenticated;
GRANT INSERT ON TABLE public.support_messages TO anon, authenticated;
GRANT SELECT, UPDATE ON TABLE public.support_messages TO authenticated;

CREATE POLICY "Anyone can submit a private assistance message"
ON public.support_messages
FOR INSERT
TO anon, authenticated
WITH CHECK (
  char_length(btrim(sender_name)) BETWEEN 1 AND 80
  AND char_length(btrim(message)) BETWEEN 5 AND 3000
  AND (sender_contact IS NULL OR char_length(sender_contact) <= 160)
  AND status = 'new'
);

CREATE POLICY "Only admins can read assistance messages"
ON public.support_messages
FOR SELECT
TO authenticated
USING (public.has_role((select auth.uid()), 'admin'));

CREATE POLICY "Only admins can update assistance messages"
ON public.support_messages
FOR UPDATE
TO authenticated
USING (public.has_role((select auth.uid()), 'admin'))
WITH CHECK (
  public.has_role((select auth.uid()), 'admin')
  AND status IN ('new', 'read', 'replied')
);

CREATE INDEX support_messages_created_at_idx
ON public.support_messages (created_at DESC);