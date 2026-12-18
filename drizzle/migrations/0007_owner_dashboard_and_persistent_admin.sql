-- PLUM TV owner access and complete audience reporting.
-- Only the verified owner email supplied by the app owner is granted the admin role.
CREATE OR REPLACE FUNCTION public.grant_plum_owner_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF lower(coalesce(NEW.email, '')) = 'sibandanondumiso10@gmail.com'
     AND NEW.email_confirmed_at IS NOT NULL THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS plum_owner_admin_on_signup ON auth.users;
CREATE TRIGGER plum_owner_admin_on_signup
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.grant_plum_owner_admin();

DROP TRIGGER IF EXISTS plum_owner_admin_on_confirmation ON auth.users;
CREATE TRIGGER plum_owner_admin_on_confirmation
AFTER UPDATE OF email, email_confirmed_at ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.grant_plum_owner_admin();

-- Backfill the verified owner account if it already exists.
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin'
FROM auth.users
WHERE lower(coalesce(email, '')) = 'sibandanondumiso10@gmail.com'
  AND email_confirmed_at IS NOT NULL
ON CONFLICT (user_id, role) DO NOTHING;

CREATE OR REPLACE FUNCTION public.get_admin_analytics()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'visitors', (SELECT count(DISTINCT visitor_id) FROM public.plum_site_sessions),
    'activeVisitors', (SELECT count(DISTINCT visitor_id) FROM public.plum_site_sessions WHERE last_seen > now() - interval '5 minutes'),
    'pageViews', (SELECT coalesce(sum(page_views), 0) FROM public.plum_site_sessions),
    'signups', (SELECT count(*) FROM public.plum_auth_events WHERE event_type = 'signup'),
    'signins', (SELECT count(*) FROM public.plum_signin_sessions),
    'watchingNow', (SELECT count(*) FROM public.plum_site_sessions WHERE last_seen > now() - interval '90 seconds' AND current_path ~ '^/(live|watch|title)(/|$)'),
    'plays', (SELECT coalesce(sum(views), 0) FROM public.titles),
    'publishedChannels', (SELECT count(*) FROM public.channels WHERE is_published),
    'topMovies', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', ranked.id, 'title', ranked.title, 'category', ranked.category, 'views', ranked.views) ORDER BY ranked.views DESC, ranked.title ASC)
      FROM (
        SELECT id, title, category, views
        FROM public.titles
        WHERE is_published AND category IN ('movie', 'series', 'drama')
        ORDER BY views DESC, title ASC
        LIMIT 10
      ) AS ranked
    ), '[]'::jsonb)
  ) INTO result;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_analytics() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_analytics() TO authenticated;