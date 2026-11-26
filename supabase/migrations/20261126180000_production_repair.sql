-- Authoritative reconciliation of the inspected Production baseline.
-- Execute inside ONE transaction after verifying the backup and closed Auth signup.
-- Historical migrations were not applied and must not be falsely recorded as applied.
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '60s';

DO $preflight$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.site_settings WHERE id = 1) THEN
    RAISE EXCEPTION 'Existing settings singleton is required';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'portfolio-media' AND public = false) THEN
    RAISE EXCEPTION 'Existing portfolio-media bucket must remain private';
  END IF;
  IF to_regclass('public.contact_request_limits') IS NOT NULL AND
    obj_description(to_regclass('public.contact_request_limits'), 'pg_class') IS DISTINCT FROM 'SparkLab production contact counters v2' THEN
    RAISE EXCEPTION 'Unexpected existing contact counter table; inspect before proceeding';
  END IF;
  IF to_regprocedure('public.consume_contact_rate_limit(text,text)') IS NOT NULL AND
    obj_description(to_regprocedure('public.consume_contact_rate_limit(text,text)'), 'pg_proc') IS DISTINCT FROM 'SparkLab production contact limiter v2' THEN
    RAISE EXCEPTION 'Unexpected existing contact RPC; inspect before proceeding';
  END IF;
END
$preflight$;

-- Keep the compatibility function name, without profiles, custom roles, flags or metadata.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $account$
  SELECT (SELECT auth.role()) = 'authenticated'
    AND (SELECT auth.uid()) IS NOT NULL
    AND (SELECT auth.jwt()->>'is_anonymous') IS DISTINCT FROM 'true';
$account$;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- OG is the existing UI fallback. Adding this flag never replaces the seven stored colors.
ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS theme_design text NOT NULL DEFAULT 'og',
  ADD COLUMN IF NOT EXISTS process_colors jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS visual_overrides jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.site_settings
  ALTER COLUMN theme_design SET DEFAULT 'og', ALTER COLUMN theme_design SET NOT NULL,
  ALTER COLUMN process_colors SET DEFAULT '{}'::jsonb, ALTER COLUMN process_colors SET NOT NULL,
  ALTER COLUMN visual_overrides SET DEFAULT '{}'::jsonb, ALTER COLUMN visual_overrides SET NOT NULL;
DO $constraints$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.site_settings'::regclass AND conname='sparklab_theme_design_check') THEN
    ALTER TABLE public.site_settings ADD CONSTRAINT sparklab_theme_design_check CHECK (theme_design IN ('modern','og'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.site_settings'::regclass AND conname='sparklab_process_colors_check') THEN
    ALTER TABLE public.site_settings ADD CONSTRAINT sparklab_process_colors_check CHECK (jsonb_typeof(process_colors)='object');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.site_settings'::regclass AND conname='sparklab_visual_overrides_check') THEN
    ALTER TABLE public.site_settings ADD CONSTRAINT sparklab_visual_overrides_check CHECK (jsonb_typeof(visual_overrides)='object');
  END IF;
END
$constraints$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated, service_role;
-- Scope defaults to application objects created by the migration owner. Managed schemas
-- and Supabase-owned role defaults are deliberately left untouched.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC, anon, authenticated, service_role;

DO $reset$
DECLARE target text; columns text; existing record;
BEGIN
  FOREACH target IN ARRAY ARRAY['admin_profiles','site_settings','project_categories','projects','project_media'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',target);
    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC, anon, authenticated, service_role',target);
    SELECT string_agg(quote_ident(attname),',') INTO columns FROM pg_attribute
      WHERE attrelid=format('public.%I',target)::regclass AND attnum>0 AND NOT attisdropped;
    EXECUTE format('REVOKE ALL PRIVILEGES (%s) ON public.%I FROM PUBLIC, anon, authenticated, service_role',columns,target);
    FOR existing IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename=target LOOP
      EXECUTE format('DROP POLICY %I ON public.%I',existing.policyname,target);
    END LOOP;
  END LOOP;
END
$reset$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_profiles, public.project_categories, public.projects, public.project_media TO authenticated;
GRANT SELECT (id,category_id,slug,title,description,technologies,cover_path,cover_alt,live_url,github_url,sort_order,published_at) ON public.projects TO anon;
GRANT SELECT (id,slug,name) ON public.project_categories TO anon;
GRANT SELECT (id,project_id,kind,storage_path,external_url,alt_text,caption,sort_order) ON public.project_media TO anon;
GRANT SELECT (id,primary_color,secondary_color,background_color,text_color,accent_color,muted_text_color,surface_color,public_email,theme_design,process_colors,visual_overrides) ON public.site_settings TO anon, authenticated;
GRANT UPDATE (primary_color,secondary_color,background_color,text_color,accent_color,muted_text_color,surface_color,public_email,theme_design,process_colors,visual_overrides) ON public.site_settings TO authenticated;

CREATE POLICY sparklab_account ON public.admin_profiles FOR ALL TO authenticated USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));
CREATE POLICY sparklab_account ON public.projects FOR ALL TO authenticated USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));
CREATE POLICY sparklab_account ON public.project_categories FOR ALL TO authenticated USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));
CREATE POLICY sparklab_account ON public.project_media FOR ALL TO authenticated USING ((SELECT public.is_admin())) WITH CHECK ((SELECT public.is_admin()));
CREATE POLICY sparklab_public ON public.projects FOR SELECT TO anon USING (published_at IS NOT NULL);
CREATE POLICY sparklab_public ON public.project_categories FOR SELECT TO anon USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.category_id=project_categories.id AND p.published_at IS NOT NULL));
CREATE POLICY sparklab_public ON public.project_media FOR SELECT TO anon USING (EXISTS (SELECT 1 FROM public.projects p WHERE p.id=project_media.project_id AND p.published_at IS NOT NULL));
CREATE POLICY sparklab_public ON public.site_settings FOR SELECT TO anon USING (id=1);
CREATE POLICY sparklab_account_read ON public.site_settings FOR SELECT TO authenticated USING (id=1 AND (SELECT public.is_admin()));
CREATE POLICY sparklab_account_update ON public.site_settings FOR UPDATE TO authenticated USING (id=1 AND (SELECT public.is_admin())) WITH CHECK (id=1 AND (SELECT public.is_admin()));

-- Shared management access is independent of object owner. Original root assets cannot
-- be overwritten/deleted. Current replacements upload a new UUID path then swap metadata.
-- UPDATE also supports future upserts, but only for eligible generated paths.
DO $storage$
DECLARE existing record; verb text;
  account constant text := 'bucket_id = ''portfolio-media'' AND (SELECT public.is_admin())';
  generated constant text := 'name ~ ''^(projects/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(cover|gallery|demo)|site-visuals/[a-z0-9-]+)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg|jpeg|png|mp4)$''';
BEGIN
  FOR existing IN SELECT policyname FROM pg_policies WHERE schemaname='storage' AND tablename='objects'
    AND (policyname LIKE 'sparklab_%' OR policyname LIKE 'portfolio_storage_%' OR policyname LIKE 'consolidated_storage_%') LOOP
    EXECUTE format('DROP POLICY %I ON storage.objects',existing.policyname);
  END LOOP;
  EXECUTE format('CREATE POLICY sparklab_read ON storage.objects FOR SELECT TO authenticated USING (%s)',account);
  EXECUTE format('CREATE POLICY sparklab_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (%s AND %s)',account,generated);
  EXECUTE format('CREATE POLICY sparklab_update ON storage.objects FOR UPDATE TO authenticated USING (%s AND %s) WITH CHECK (%s AND %s)',account,generated,account,generated);
  EXECUTE format('CREATE POLICY sparklab_delete ON storage.objects FOR DELETE TO authenticated USING (%s AND %s)',account,generated);
END
$storage$;
UPDATE storage.buckets SET file_size_limit=40000000,
  allowed_mime_types=ARRAY['image/webp','image/jpeg','image/png','video/mp4']
WHERE id='portfolio-media' AND (file_size_limit IS DISTINCT FROM 40000000 OR
  allowed_mime_types IS DISTINCT FROM ARRAY['image/webp','image/jpeg','image/png','video/mp4']);

CREATE TABLE IF NOT EXISTS public.contact_request_limits (
  key text PRIMARY KEY CHECK (key='global' OR key ~ '^(email|ip):[0-9a-f]{64}$'),
  window_start timestamptz NOT NULL,
  hits integer NOT NULL CHECK (hits BETWEEN 1 AND 50)
);
COMMENT ON TABLE public.contact_request_limits IS 'SparkLab production contact counters v2';
ALTER TABLE public.contact_request_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.contact_request_limits FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.contact_request_limits TO service_role;
DROP POLICY IF EXISTS sparklab_server ON public.contact_request_limits;
CREATE POLICY sparklab_server ON public.contact_request_limits FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.consume_contact_rate_limit(p_email text, p_identity text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $limiter$
DECLARE
  keys text[] := ARRAY['global','email:'||p_email];
  caps integer[] := ARRAY[50,5];
  current_window timestamptz;
  previous public.contact_request_limits%rowtype;
  i integer;
BEGIN
  IF p_email IS NULL OR p_email !~ '^[0-9a-f]{64}$' OR
    (p_identity IS NOT NULL AND p_identity !~ '^[0-9a-f]{64}$') THEN
    RAISE EXCEPTION 'Invalid rate-limit identity' USING errcode='22023';
  END IF;
  IF p_identity IS NOT NULL THEN
    keys:=array_append(keys,'ip:'||p_identity); caps:=array_append(caps,5);
  END IF;
  -- Serialize before choosing the window, including requests queued across a minute boundary.
  PERFORM pg_advisory_xact_lock(hashtextextended('sparklab-contact-global-v2',0));
  current_window:=date_trunc('minute',clock_timestamp());
  FOR i IN 1..array_length(keys,1) LOOP
    SELECT * INTO previous FROM public.contact_request_limits WHERE key=keys[i];
    IF FOUND AND previous.window_start=current_window AND previous.hits>=caps[i] THEN RETURN false; END IF;
  END LOOP;
  FOR i IN 1..array_length(keys,1) LOOP
    INSERT INTO public.contact_request_limits AS existing (key,window_start,hits) VALUES (keys[i],current_window,1)
      ON CONFLICT (key) DO UPDATE SET window_start=excluded.window_start,
        hits=CASE WHEN existing.window_start=excluded.window_start THEN existing.hits+1 ELSE 1 END;
  END LOOP;
  RETURN true;
END
$limiter$;
COMMENT ON FUNCTION public.consume_contact_rate_limit(text,text) IS 'SparkLab production contact limiter v2';
REVOKE ALL ON FUNCTION public.consume_contact_rate_limit(text,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.consume_contact_rate_limit(text,text) TO service_role;
NOTIFY pgrst, 'reload schema';
