-- Review live policies first using supabase/admin-policy-audit.sql.
-- Requires 20261124000000_public_portfolio_reads.sql.
begin;

alter table public.site_settings
  add column theme_design text not null default 'modern' check (theme_design in ('modern', 'og')),
  add column process_colors jsonb not null default '{}'::jsonb check (jsonb_typeof(process_colors) = 'object'),
  add column visual_overrides jsonb not null default '{}'::jsonb check (jsonb_typeof(visual_overrides) = 'object');

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.projects, public.project_categories, public.project_media to authenticated;
grant select (id, primary_color, secondary_color, background_color, text_color, accent_color,
    muted_text_color, surface_color, public_email, theme_design, process_colors, visual_overrides)
    on public.site_settings to authenticated;
grant update (primary_color, secondary_color, background_color, text_color, accent_color,
    muted_text_color, surface_color, public_email, theme_design, process_colors, visual_overrides)
    on public.site_settings to authenticated;
grant select (theme_design, process_colors, visual_overrides) on public.site_settings to anon;

-- Existing broad permissive policies cannot authorize API-key-only or anonymous Auth users.
-- Existing restrictive policies are left in place and must be reviewed for conflicts.
do $management$
declare
  target text;
  verb text;
  account constant text := $$((select auth.uid()) is not null and
      (select auth.jwt()->>'is_anonymous') is distinct from 'true')$$;
begin
  foreach target in array array['projects', 'project_categories', 'project_media'] loop
    execute format('create policy portfolio_management on public.%I for all to authenticated using (%s) with check (%s)', target, account, account);
    execute format('create policy portfolio_management_account on public.%I as restrictive for all to authenticated using (%s) with check (%s)', target, account, account);
    foreach verb in array array['insert', 'update', 'delete'] loop
      execute format('create policy portfolio_no_anon_%s on public.%I as restrictive for %s to anon %s',
        verb, target, verb, case verb when 'insert' then 'with check (false)' when 'update' then 'using (false) with check (false)' else 'using (false)' end);
    end loop;
  end loop;
end
$management$;

create policy portfolio_settings_manage_read on public.site_settings for select to authenticated
  using (id = 1 and (select auth.uid()) is not null and (select auth.jwt()->>'is_anonymous') is distinct from 'true');
create policy portfolio_settings_manage_update on public.site_settings for update to authenticated
  using (id = 1) with check (id = 1);
create policy portfolio_settings_account on public.site_settings as restrictive for all to authenticated
  using (id = 1 and (select auth.uid()) is not null and (select auth.jwt()->>'is_anonymous') is distinct from 'true')
  with check (id = 1 and (select auth.uid()) is not null and (select auth.jwt()->>'is_anonymous') is distinct from 'true');
create policy portfolio_settings_no_insert on public.site_settings as restrictive for insert to anon, authenticated with check (false);
create policy portfolio_settings_no_delete on public.site_settings as restrictive for delete to anon, authenticated using (false);
create policy portfolio_settings_no_anon_update on public.site_settings as restrictive for update to anon using (false) with check (false);

-- Shared portfolio management. Never grant bucket creation or public-bucket access.
create policy portfolio_storage_manage_read on storage.objects for select to authenticated
  using (bucket_id = 'portfolio-media' and (select auth.uid()) is not null
    and (select auth.jwt()->>'is_anonymous') is distinct from 'true');

create policy portfolio_storage_manage_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'portfolio-media' and (select auth.uid()) is not null
    and (select auth.jwt()->>'is_anonymous') is distinct from 'true'
    and name ~ '^(projects/[0-9a-f-]{36}/(cover|gallery|demo)|site-visuals/[a-z0-9-]+)/[A-Za-z0-9][A-Za-z0-9_-]{0,127}\.(webp|jpe?g|png|mp4)$');

create policy portfolio_storage_manage_delete on storage.objects for delete to authenticated
  using (bucket_id = 'portfolio-media' and (select auth.uid()) is not null
    and (select auth.jwt()->>'is_anonymous') is distinct from 'true'
    and name ~ '^(projects/[0-9a-f-]{36}/(cover|gallery|demo)|site-visuals/[a-z0-9-]+)/[A-Za-z0-9][A-Za-z0-9_-]{0,127}\.(webp|jpe?g|png|mp4)$');

-- These guards affect this bucket only. Objects use unique immutable paths.
create policy portfolio_storage_no_unverified_read on storage.objects as restrictive for select to anon, authenticated
  using (bucket_id <> 'portfolio-media' or ((select auth.uid()) is not null
    and (select auth.jwt()->>'is_anonymous') is distinct from 'true'));
create policy portfolio_storage_no_unverified_insert on storage.objects as restrictive for insert to anon, authenticated
  with check (bucket_id <> 'portfolio-media' or ((select auth.uid()) is not null
    and (select auth.jwt()->>'is_anonymous') is distinct from 'true'
    and name ~ '^(projects/[0-9a-f-]{36}/(cover|gallery|demo)|site-visuals/[a-z0-9-]+)/[A-Za-z0-9][A-Za-z0-9_-]{0,127}\.(webp|jpe?g|png|mp4)$'));
create policy portfolio_storage_no_unverified_delete on storage.objects as restrictive for delete to anon, authenticated
  using (bucket_id <> 'portfolio-media' or ((select auth.uid()) is not null
    and (select auth.jwt()->>'is_anonymous') is distinct from 'true'
    and name ~ '^(projects/[0-9a-f-]{36}/(cover|gallery|demo)|site-visuals/[a-z0-9-]+)/[A-Za-z0-9][A-Za-z0-9_-]{0,127}\.(webp|jpe?g|png|mp4)$'));
create policy portfolio_storage_no_overwrite on storage.objects as restrictive for update to anon, authenticated
  using (bucket_id <> 'portfolio-media') with check (bucket_id <> 'portfolio-media');

commit;
