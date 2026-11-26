\set ON_ERROR_STOP on

begin;

do $$
begin
  if current_database() <> 'sparklab_theme_preview'
    or inet_server_addr() is distinct from '127.0.0.1'::inet then
    raise exception 'Run this fixture in the dedicated loopback theme preview database.';
  end if;
end;
$$;

create table if not exists public.site_settings (
  id integer primary key check (id = 1),
  primary_color text not null,
  secondary_color text not null,
  background_color text not null,
  text_color text not null,
  accent_color text not null,
  muted_text_color text not null,
  surface_color text not null,
  public_email text,
  updated_at timestamptz not null default now()
);

insert into public.site_settings (
  id, primary_color, secondary_color, background_color, text_color, accent_color,
  muted_text_color, surface_color, public_email
) values (1, '#d96b32', '#b9562d', '#fffcf8', '#242321', '#fff0e5', '#77716b', '#f0ede8', 'heysparklab@gmail.com')
on conflict (id) do nothing;

alter table public.site_settings enable row level security;
grant usage on schema public to sparklab_theme_editor;
grant select (id, primary_color, secondary_color, background_color, text_color, accent_color,
  muted_text_color, surface_color, public_email) on public.site_settings to sparklab_theme_editor;
grant update (primary_color, secondary_color, background_color, text_color, accent_color,
  muted_text_color, surface_color) on public.site_settings to sparklab_theme_editor;

drop policy if exists local_preview_read_theme on public.site_settings;
create policy local_preview_read_theme on public.site_settings
  for select to sparklab_theme_editor using (id = 1);
drop policy if exists local_preview_update_theme on public.site_settings;
create policy local_preview_update_theme on public.site_settings
  for update to sparklab_theme_editor using (id = 1) with check (id = 1);

commit;
