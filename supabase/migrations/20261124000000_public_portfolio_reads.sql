begin;

alter table public.projects enable row level security;
alter table public.project_categories enable row level security;
alter table public.project_media enable row level security;
alter table public.site_settings enable row level security;

grant select (id, category_id, slug, title, description, technologies, cover_path, cover_alt,
    live_url, github_url, sort_order, published_at) on public.projects to anon;
grant select (id, slug, name) on public.project_categories to anon;
grant select (id, project_id, kind, storage_path, external_url, alt_text, caption, sort_order)
    on public.project_media to anon;
grant select (id, primary_color, secondary_color, background_color, text_color, accent_color,
    muted_text_color, surface_color, public_email) on public.site_settings to anon;

-- The restrictive policies preserve publication rules even if broader permissive
-- policies already exist. They apply only to anonymous SELECT requests.
create policy portfolio_read_projects on public.projects for select to anon using (true);
create policy portfolio_limit_projects on public.projects as restrictive for select to anon
    using (published_at is not null);

create policy portfolio_read_categories on public.project_categories for select to anon using (true);
create policy portfolio_limit_categories on public.project_categories as restrictive for select to anon
    using (exists (
        select 1 from public.projects
        where projects.category_id = project_categories.id and projects.published_at is not null
    ));

create policy portfolio_read_media on public.project_media for select to anon using (true);
create policy portfolio_limit_media on public.project_media as restrictive for select to anon
    using (exists (
        select 1 from public.projects
        where projects.id = project_media.project_id and projects.published_at is not null
    ));

create policy portfolio_read_settings on public.site_settings for select to anon using (true);
create policy portfolio_limit_settings on public.site_settings as restrictive for select to anon using (id = 1);

commit;
