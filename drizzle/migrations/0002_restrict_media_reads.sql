DROP POLICY IF EXISTS "Public reads plum media" ON storage.objects;
CREATE POLICY "Admin reads plum media" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = ANY (ARRAY['posters'::text, 'videos'::text]) AND public.has_role(auth.uid(), 'admin'::public.app_role));