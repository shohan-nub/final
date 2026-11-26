-- Read-only inventory for review before applying the management migration.
select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where (schemaname = 'public' and tablename in
       ('projects', 'project_categories', 'project_media', 'site_settings', 'admin_profiles'))
   or (schemaname = 'storage' and tablename = 'objects')
order by schemaname, tablename, policyname;

select id, public from storage.buckets where id = 'portfolio-media';


-- Confirm schema shape and effective grants without reading portfolio content.
select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public' and table_name in
  ('projects', 'project_categories', 'project_media', 'site_settings')
order by table_name, ordinal_position;

select grantee, table_name, privilege_type
from information_schema.role_table_grants
where table_schema = 'public' and table_name in
  ('projects', 'project_categories', 'project_media', 'site_settings')
  and grantee in ('anon', 'authenticated', 'service_role')
order by table_name, grantee, privilege_type;

select grantee, table_name, column_name, privilege_type
from information_schema.column_privileges
where table_schema = 'public' and table_name in
  ('projects', 'project_categories', 'project_media', 'site_settings')
  and grantee in ('anon', 'authenticated', 'service_role')
order by table_name, grantee, column_name, privilege_type;

select id from public.site_settings where id = 1;


-- Inspect any pre-existing technical limiter objects before approving the repair.
select n.nspname as schema_name, p.proname, pg_get_function_identity_arguments(p.oid) as arguments,
       p.prosecdef as security_definer, obj_description(p.oid, 'pg_proc') as purpose,
       pg_get_functiondef(p.oid) as definition
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'consume_contact_rate_limit';
select to_regclass('public.contact_request_limits') as existing_contact_counter;
