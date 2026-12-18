-- Count confirmed playback separately from visitors who merely open a player page.
CREATE TABLE IF NOT EXISTS public.plum_playback_sessions (
  session_id uuid PRIMARY KEY,
  visitor_id uuid NOT NULL,
  media_type text NOT NULL CHECK (media_type IN ('title', 'live')),
  media_id text NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now(),
  is_active boolean NOT NULL DEFAULT true
);
CREATE INDEX IF NOT EXISTS plum_playback_sessions_active_idx
  ON public.plum_playback_sessions(last_seen DESC) WHERE is_active = true;
ALTER TABLE public.plum_playback_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plum_playback_sessions FROM anon, authenticated;
GRANT ALL ON public.plum_playback_sessions TO service_role;

CREATE OR REPLACE FUNCTION public.record_playback_presence(
  _visitor_id uuid,
  _session_id uuid,
  _media_type text,
  _media_id text,
  _is_active boolean DEFAULT true
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF _visitor_id IS NULL OR _session_id IS NULL OR _media_type NOT IN ('title', 'live') THEN
    RETURN;
  END IF;
  IF _is_active THEN
    INSERT INTO public.plum_playback_sessions(session_id, visitor_id, media_type, media_id, started_at, last_seen, is_active)
    VALUES (_session_id, _visitor_id, _media_type, left(coalesce(_media_id, ''), 200), now(), now(), true)
    ON CONFLICT (session_id) DO UPDATE
      SET last_seen = now(), is_active = true, media_id = EXCLUDED.media_id;
  ELSE
    UPDATE public.plum_playback_sessions SET last_seen = now(), is_active = false
    WHERE session_id = _session_id AND visitor_id = _visitor_id;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.record_playback_presence(uuid,uuid,text,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_playback_presence(uuid,uuid,text,text,boolean) TO anon, authenticated;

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
    'watchingNow', (SELECT count(DISTINCT visitor_id) FROM public.plum_playback_sessions WHERE is_active AND last_seen >= now() - interval '90 seconds'),
    'liveViewers', (SELECT count(DISTINCT visitor_id) FROM public.plum_playback_sessions WHERE is_active AND media_type = 'live' AND last_seen >= now() - interval '90 seconds'),
    'browsingPlayers', (SELECT count(DISTINCT visitor_id) FROM public.plum_site_sessions WHERE last_seen >= now() - interval '5 minutes' AND (current_path LIKE '/watch/%' OR current_path LIKE '/live/%')),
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