CREATE OR REPLACE FUNCTION public.get_admin_analytics()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO public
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
    'topMovies', (SELECT coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) FROM (SELECT id,title,category,views FROM public.titles WHERE views > 0 ORDER BY views DESC,id LIMIT 10) r)
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_admin_analytics() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_analytics() TO authenticated, service_role;