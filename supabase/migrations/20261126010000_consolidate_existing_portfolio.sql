-- CANDIDATE: confirmed Production target https://nfpvusozzjugclzbrbtw.supabase.co
-- Run production-inspection.sql and verify a database backup when available before execution.
-- Legacy is_admin()/admin_profiles dependencies require live inspection before finalizing this repair.
-- Additive reconciliation for existing portfolio tables. No records, tables or objects are deleted.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

do $preflight$
begin
  if to_regclass('public.contact_request_limits') is not null and
     obj_description(to_regclass('public.contact_request_limits'), 'pg_class') is distinct from 'SparkLab consolidation contact counters v1' then
    raise exception 'Review required: contact_request_limits already exists outside this repair';
  end if;
  if to_regprocedure('public.consume_contact_rate_limit(text,text)') is not null and
     obj_description(to_regprocedure('public.consume_contact_rate_limit(text,text)'), 'pg_proc') is distinct from 'SparkLab consolidation contact limiter v1' then
    raise exception 'Review required: consume_contact_rate_limit already exists outside this repair';
  end if;
  if not exists (select 1 from storage.buckets where id = 'portfolio-media' and public = false) then
    raise exception 'Review required: existing portfolio-media bucket must be private; nothing was changed';
  end if;
  if not exists (select 1 from public.site_settings where id = 1) then
    raise exception 'Review required: existing site_settings singleton id=1 is missing; do not invent or replace settings';
  end if;
end
$preflight$;

alter table public.site_settings
  add column if not exists theme_design text not null default 'og' check (theme_design in ('modern', 'og')),
  add column if not exists process_colors jsonb not null default '{}'::jsonb check (jsonb_typeof(process_colors) = 'object'),
  add column if not exists visual_overrides jsonb not null default '{}'::jsonb check (jsonb_typeof(visual_overrides) = 'object');

grant usage on schema public to anon, authenticated;
alter table public.projects enable row level security;
alter table public.project_categories enable row level security;
alter table public.project_media enable row level security;
alter table public.site_settings enable row level security;

grant select (id, category_id, slug, title, description, technologies, cover_path, cover_alt,
 live_url, github_url, sort_order, published_at) on public.projects to anon;
grant select (id, slug, name) on public.project_categories to anon;
grant select (id, project_id, kind, storage_path, external_url, alt_text, caption, sort_order) on public.project_media to anon;
grant select (id, primary_color, secondary_color, background_color, text_color, accent_color,
 muted_text_color, surface_color, public_email, theme_design, process_colors, visual_overrides) on public.site_settings to anon, authenticated;
grant select, insert, update, delete on public.projects, public.project_categories, public.project_media to authenticated;
grant update (primary_color, secondary_color, background_color, text_color, accent_color,
 muted_text_color, surface_color, public_email, theme_design, process_colors, visual_overrides) on public.site_settings to authenticated;

-- Temporary helper: adds only this repair's policies, leaves every existing policy intact.
-- Existing restrictive policies can still block access; inspect admin-policy-audit.sql first.
create function pg_temp.ensure_portfolio_policy(policy_name text, target regclass, command text,
 target_role text, using_clause text, check_clause text, restrictive boolean default false)
returns void language plpgsql security invoker as $helper$
begin
  if not exists (select 1 from pg_policy where polrelid = target and polname = policy_name) then
    execute format('create policy %I on %s as %s for %s to %I%s%s', policy_name, target,
      case when restrictive then 'restrictive' else 'permissive' end, command, target_role,
      case when using_clause is null then '' else ' using (' || using_clause || ')' end,
      case when check_clause is null then '' else ' with check (' || check_clause || ')' end);
  end if;
end
$helper$;

select pg_temp.ensure_portfolio_policy('consolidated_public_read', 'public.projects'::regclass, 'select', 'anon', 'published_at is not null', null, false);
select pg_temp.ensure_portfolio_policy('consolidated_public_visibility', 'public.projects'::regclass, 'select', 'anon', 'published_at is not null', null, true);
select pg_temp.ensure_portfolio_policy('consolidated_account', 'public.projects'::regclass, 'all', 'authenticated', '(select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true''', '(select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true''', true);
select pg_temp.ensure_portfolio_policy('consolidated_no_anon_insert', 'public.projects'::regclass, 'insert', 'anon', null, 'false', true);
select pg_temp.ensure_portfolio_policy('consolidated_no_anon_update', 'public.projects'::regclass, 'update', 'anon', 'false', 'false', true);
select pg_temp.ensure_portfolio_policy('consolidated_no_anon_delete', 'public.projects'::regclass, 'delete', 'anon', 'false', null, true);
select pg_temp.ensure_portfolio_policy('consolidated_public_read', 'public.project_categories'::regclass, 'select', 'anon', 'exists (select 1 from public.projects p where p.category_id = project_categories.id and p.published_at is not null)', null, false);
select pg_temp.ensure_portfolio_policy('consolidated_public_visibility', 'public.project_categories'::regclass, 'select', 'anon', 'exists (select 1 from public.projects p where p.category_id = project_categories.id and p.published_at is not null)', null, true);
select pg_temp.ensure_portfolio_policy('consolidated_account', 'public.project_categories'::regclass, 'all', 'authenticated', '(select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true''', '(select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true''', true);
select pg_temp.ensure_portfolio_policy('consolidated_no_anon_insert', 'public.project_categories'::regclass, 'insert', 'anon', null, 'false', true);
select pg_temp.ensure_portfolio_policy('consolidated_no_anon_update', 'public.project_categories'::regclass, 'update', 'anon', 'false', 'false', true);
select pg_temp.ensure_portfolio_policy('consolidated_no_anon_delete', 'public.project_categories'::regclass, 'delete', 'anon', 'false', null, true);
select pg_temp.ensure_portfolio_policy('consolidated_public_read', 'public.project_media'::regclass, 'select', 'anon', 'exists (select 1 from public.projects p where p.id = project_media.project_id and p.published_at is not null)', null, false);
select pg_temp.ensure_portfolio_policy('consolidated_public_visibility', 'public.project_media'::regclass, 'select', 'anon', 'exists (select 1 from public.projects p where p.id = project_media.project_id and p.published_at is not null)', null, true);
select pg_temp.ensure_portfolio_policy('consolidated_account', 'public.project_media'::regclass, 'all', 'authenticated', '(select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true''', '(select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true''', true);
select pg_temp.ensure_portfolio_policy('consolidated_no_anon_insert', 'public.project_media'::regclass, 'insert', 'anon', null, 'false', true);
select pg_temp.ensure_portfolio_policy('consolidated_no_anon_update', 'public.project_media'::regclass, 'update', 'anon', 'false', 'false', true);
select pg_temp.ensure_portfolio_policy('consolidated_no_anon_delete', 'public.project_media'::regclass, 'delete', 'anon', 'false', null, true);
select pg_temp.ensure_portfolio_policy('consolidated_public_read', 'public.site_settings'::regclass, 'select', 'anon', 'id = 1', null, false);
select pg_temp.ensure_portfolio_policy('consolidated_public_visibility', 'public.site_settings'::regclass, 'select', 'anon', 'id = 1', null, true);
select pg_temp.ensure_portfolio_policy('consolidated_account', 'public.site_settings'::regclass, 'all', 'authenticated', 'id = 1 and (select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true''', 'id = 1 and (select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true''', true);
select pg_temp.ensure_portfolio_policy('consolidated_no_anon_insert', 'public.site_settings'::regclass, 'insert', 'anon', null, 'false', true);
select pg_temp.ensure_portfolio_policy('consolidated_no_anon_update', 'public.site_settings'::regclass, 'update', 'anon', 'false', 'false', true);
select pg_temp.ensure_portfolio_policy('consolidated_no_anon_delete', 'public.site_settings'::regclass, 'delete', 'anon', 'false', null, true);
select pg_temp.ensure_portfolio_policy('consolidated_management', 'public.projects'::regclass, 'all', 'authenticated', '(select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true''', '(select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true''', false);
select pg_temp.ensure_portfolio_policy('consolidated_management', 'public.project_categories'::regclass, 'all', 'authenticated', '(select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true''', '(select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true''', false);
select pg_temp.ensure_portfolio_policy('consolidated_management', 'public.project_media'::regclass, 'all', 'authenticated', '(select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true''', '(select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true''', false);
select pg_temp.ensure_portfolio_policy('consolidated_settings_read', 'public.site_settings'::regclass, 'select', 'authenticated', 'id = 1', null, false);
select pg_temp.ensure_portfolio_policy('consolidated_settings_update', 'public.site_settings'::regclass, 'update', 'authenticated', 'id = 1', 'id = 1', false);
select pg_temp.ensure_portfolio_policy('consolidated_settings_no_insert', 'public.site_settings'::regclass, 'insert', 'authenticated', null, 'false', true);
select pg_temp.ensure_portfolio_policy('consolidated_settings_no_delete', 'public.site_settings'::regclass, 'delete', 'authenticated', 'false', null, true);
select pg_temp.ensure_portfolio_policy('consolidated_storage_select', 'storage.objects'::regclass, 'select', 'authenticated', 'bucket_id = ''portfolio-media'' and ((select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true'')', null, false);
select pg_temp.ensure_portfolio_policy('consolidated_storage_anon_select', 'storage.objects'::regclass, 'select', 'anon', 'bucket_id <> ''portfolio-media'' or ((select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true'')', null, true);
select pg_temp.ensure_portfolio_policy('consolidated_storage_authenticated_select', 'storage.objects'::regclass, 'select', 'authenticated', 'bucket_id <> ''portfolio-media'' or ((select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true'')', null, true);
select pg_temp.ensure_portfolio_policy('consolidated_storage_insert', 'storage.objects'::regclass, 'insert', 'authenticated', null, 'bucket_id = ''portfolio-media'' and ((select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true'') and name ~ ''^(projects/[0-9a-f-]{36}/(cover|gallery|demo)|site-visuals/[a-z0-9-]+)/[A-Za-z0-9][A-Za-z0-9_-]{0,127}\.(webp|jpe?g|png|mp4)$''', false);
select pg_temp.ensure_portfolio_policy('consolidated_storage_anon_insert', 'storage.objects'::regclass, 'insert', 'anon', null, 'bucket_id <> ''portfolio-media'' or ((select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true'' and name ~ ''^(projects/[0-9a-f-]{36}/(cover|gallery|demo)|site-visuals/[a-z0-9-]+)/[A-Za-z0-9][A-Za-z0-9_-]{0,127}\.(webp|jpe?g|png|mp4)$'')', true);
select pg_temp.ensure_portfolio_policy('consolidated_storage_authenticated_insert', 'storage.objects'::regclass, 'insert', 'authenticated', null, 'bucket_id <> ''portfolio-media'' or ((select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true'' and name ~ ''^(projects/[0-9a-f-]{36}/(cover|gallery|demo)|site-visuals/[a-z0-9-]+)/[A-Za-z0-9][A-Za-z0-9_-]{0,127}\.(webp|jpe?g|png|mp4)$'')', true);
select pg_temp.ensure_portfolio_policy('consolidated_storage_delete', 'storage.objects'::regclass, 'delete', 'authenticated', 'bucket_id = ''portfolio-media'' and ((select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true'') and name ~ ''^(projects/[0-9a-f-]{36}/(cover|gallery|demo)|site-visuals/[a-z0-9-]+)/[A-Za-z0-9][A-Za-z0-9_-]{0,127}\.(webp|jpe?g|png|mp4)$''', null, false);
select pg_temp.ensure_portfolio_policy('consolidated_storage_anon_delete', 'storage.objects'::regclass, 'delete', 'anon', 'bucket_id <> ''portfolio-media'' or ((select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true'' and name ~ ''^(projects/[0-9a-f-]{36}/(cover|gallery|demo)|site-visuals/[a-z0-9-]+)/[A-Za-z0-9][A-Za-z0-9_-]{0,127}\.(webp|jpe?g|png|mp4)$'')', null, true);
select pg_temp.ensure_portfolio_policy('consolidated_storage_authenticated_delete', 'storage.objects'::regclass, 'delete', 'authenticated', 'bucket_id <> ''portfolio-media'' or ((select auth.uid()) is not null and (select auth.jwt()->>''is_anonymous'') is distinct from ''true'' and name ~ ''^(projects/[0-9a-f-]{36}/(cover|gallery|demo)|site-visuals/[a-z0-9-]+)/[A-Za-z0-9][A-Za-z0-9_-]{0,127}\.(webp|jpe?g|png|mp4)$'')', null, true);
select pg_temp.ensure_portfolio_policy('consolidated_storage_no_overwrite_anon', 'storage.objects'::regclass, 'update', 'anon', 'bucket_id <> ''portfolio-media''', 'bucket_id <> ''portfolio-media''', true);
select pg_temp.ensure_portfolio_policy('consolidated_storage_no_overwrite_authenticated', 'storage.objects'::regclass, 'update', 'authenticated', 'bucket_id <> ''portfolio-media''', 'bucket_id <> ''portfolio-media''', true);

-- Technical abuse counters only. Management continues to use each user's authenticated client.
create table if not exists public.contact_request_limits (
  key text primary key,
  window_start timestamptz not null,
  hits integer not null check (hits >= 0)
);
comment on table public.contact_request_limits is 'SparkLab consolidation contact counters v1';
alter table public.contact_request_limits enable row level security;
revoke all on public.contact_request_limits from public, anon, authenticated;
grant select, insert, update on public.contact_request_limits to service_role;
select pg_temp.ensure_portfolio_policy('consolidated_contact_counter', 'public.contact_request_limits'::regclass,
 'all', 'service_role', 'true', 'true');

create or replace function public.consume_contact_rate_limit(p_email text, p_identity text default null)
returns boolean language plpgsql security invoker set search_path = public, pg_temp as $limiter$
declare
  keys text[] := array['global', 'email:' || p_email];
  caps integer[] := array[50, 5];
  current_window timestamptz := date_trunc('minute', clock_timestamp());
  previous public.contact_request_limits%rowtype;
  i integer;
begin
  if p_email is null or p_email !~ '^[0-9a-f]{64}$' or
    (p_identity is not null and p_identity !~ '^[0-9a-f]{64}$') then
    raise exception 'Invalid rate-limit identity' using errcode = '22023';
  end if;
  if p_identity is not null then
    keys := array_append(keys, 'ip:' || p_identity);
    caps := array_append(caps, 5);
  end if;
  -- Every request locks global first. Checks and increments share one transaction.
  for i in 1..array_length(keys, 1) loop
    perform pg_advisory_xact_lock(hashtextextended('sparklab-contact:' || keys[i], 0));
  end loop;
  for i in 1..array_length(keys, 1) loop
    select * into previous from public.contact_request_limits where key = keys[i];
    if found and previous.window_start = current_window and previous.hits >= caps[i] then return false; end if;
  end loop;
  for i in 1..array_length(keys, 1) loop
    insert into public.contact_request_limits as existing (key, window_start, hits)
      values (keys[i], current_window, 1)
      on conflict (key) do update set window_start = excluded.window_start,
        hits = case when existing.window_start = excluded.window_start then existing.hits + 1 else 1 end;
  end loop;
  return true;
end
$limiter$;
comment on function public.consume_contact_rate_limit(text, text) is 'SparkLab consolidation contact limiter v1';
revoke all on function public.consume_contact_rate_limit(text, text) from public, anon, authenticated;
grant execute on function public.consume_contact_rate_limit(text, text) to service_role;
notify pgrst, 'reload schema';
commit;
