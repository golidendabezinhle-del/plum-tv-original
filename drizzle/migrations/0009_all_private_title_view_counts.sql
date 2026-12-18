-- Keep per-title view totals private and return every published movie/series to the owner dashboard.
CREATE OR REPLACE FUNCTION public.get_admin_analytics()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'visitors', (SELECT count(DISTINCT visitor_id) FROM public.plum_site_sessions),
    'activeVisitors', (SELECT count(DISTINCT visitor_id) FROM public.plum_site_sessions WHERE last_seen >= now() - interval '5 minutes'),
    'pageViews', (SELECT coalesce(sum(page_views), 0) FROM public.plum_site_sessions),
    'watchingNow', (SELECT count(DISTINCT visitor_id) FROM public.plum_site_sessions WHERE last_seen >= now() - interval '5 minutes' AND (current_path LIKE '/watch/%' OR current_path LIKE '/live/%')),
    'signups', (SELECT count(*) FROM auth.users WHERE NOT is_anonymous),
    'signins', (SELECT count(*) FROM public.plum_signin_sessions),
    'plays', (SELECT coalesce(sum(views), 0) FROM public.titles),
    'publishedChannels', (SELECT count(*) FROM public.channels WHERE is_published),
    'topMovies', (
      SELECT coalesce(
        jsonb_agg(jsonb_build_object('id', ranked.id, 'title', ranked.title, 'category', ranked.category, 'views', ranked.views) ORDER BY ranked.views DESC, ranked.title ASC),
        '[]'::jsonb
      )
      FROM (
        SELECT id, title, category, views
        FROM public.titles
        WHERE is_published = true AND category IN ('movie', 'series', 'drama')
        ORDER BY views DESC, title ASC
      ) AS ranked
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_analytics() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_analytics() TO authenticated;