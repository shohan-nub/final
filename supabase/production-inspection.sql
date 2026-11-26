-- Read-only preflight for SparkLab Production: nfpvusozzjugclzbrbtw.
-- Run through the confirmed project connection before approving any repair SQL.
begin transaction read only;
set local statement_timeout = '20s';

select current_database() as database_name, current_user as inspection_role,
       current_setting('server_version') as postgres_version,
       current_setting('app.settings.api_external_url', true) as configured_public_api_url;

select n.nspname as schema_name, c.relname, c.relkind, c.relrowsecurity, c.relforcerowsecurity,
       pg_get_userbyid(c.relowner) as owner, c.reltuples::bigint as estimated_rows
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in
 ('projects','project_categories','project_media','site_settings','admin_profiles','contact_request_limits')
order by c.relname;

select table_name, column_name, data_type, udt_name, is_nullable, column_default
from information_schema.columns
where table_schema='public' and table_name in
 ('projects','project_categories','project_media','site_settings','admin_profiles','contact_request_limits')
order by table_name, ordinal_position;

select n.nspname, c.relname, con.conname, con.contype, pg_get_constraintdef(con.oid,true) as definition
from pg_constraint con join pg_class c on c.oid=con.conrelid join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname in
 ('projects','project_categories','project_media','site_settings','admin_profiles')
order by c.relname, con.conname;

select grantee, table_schema, table_name, privilege_type
from information_schema.role_table_grants
where table_schema in ('public','storage') and table_name in
 ('projects','project_categories','project_media','site_settings','admin_profiles','objects')
 and grantee in ('PUBLIC','anon','authenticated','service_role')
order by table_schema,table_name,grantee,privilege_type;

select grantee, table_name, column_name, privilege_type
from information_schema.column_privileges
where table_schema='public' and table_name in
 ('projects','project_categories','project_media','site_settings','admin_profiles')
 and grantee in ('PUBLIC','anon','authenticated','service_role')
order by table_name,grantee,column_name,privilege_type;

select schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
from pg_policies
where (schemaname='public' and tablename in
 ('projects','project_categories','project_media','site_settings','admin_profiles'))
 or (schemaname='storage' and tablename='objects')
order by schemaname,tablename,policyname;

-- Definition and direct SQL dependency graph for the legacy authorization predicate.
select p.oid::regprocedure as signature, p.prosecdef as security_definer, p.provolatile,
       p.proacl, pg_get_userbyid(p.proowner) as owner, pg_get_functiondef(p.oid) as definition
from pg_proc p where p.oid=to_regprocedure('public.is_admin()');
select pg_describe_object(d.classid,d.objid,d.objsubid) as dependent_object, d.deptype
from pg_depend d
where d.refclassid='pg_proc'::regclass and d.refobjid=to_regprocedure('public.is_admin()')
order by dependent_object;

-- Text search supplements pg_depend for functions using dynamic or string SQL.
select n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) as arguments,
       p.prosecdef as security_definer,md5(p.prosrc) as source_hash
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname not in ('pg_catalog','information_schema') and p.prokind in ('f','p')
 and (strpos(lower(p.prosrc),'is_admin')>0 or strpos(lower(p.prosrc),'admin_profiles')>0)
order by n.nspname,p.proname;
select schemaname,tablename,policyname,roles,cmd,qual,with_check
from pg_policies
where coalesce(qual,'') ilike '%is_admin%' or coalesce(with_check,'') ilike '%is_admin%'
 or coalesce(qual,'') ilike '%admin_profiles%' or coalesce(with_check,'') ilike '%admin_profiles%'
order by schemaname,tablename,policyname;

select table_schema,table_name,column_name,data_type
from information_schema.columns
where (table_schema='supabase_migrations' and table_name='schema_migrations')
 or (table_schema in ('public','drizzle') and table_name='__drizzle_migrations')
order by table_schema,table_name,ordinal_position;
do $history$
declare tracking text; history jsonb;
begin
 foreach tracking in array array['supabase_migrations.schema_migrations','public.__drizzle_migrations','drizzle.__drizzle_migrations'] loop
  if to_regclass(tracking) is not null then
   execute format('select coalesce(jsonb_agg(to_jsonb(m)-''statements''),''[]''::jsonb) from (select * from %s limit 1000) m',to_regclass(tracking)) into history;
   raise notice 'Migration history %: %',tracking,history;
  end if;
 end loop;
end
$history$;

select id, public, file_size_limit, allowed_mime_types from storage.buckets where id='portfolio-media';
select bucket_id,count(*) as objects from storage.objects where bucket_id='portfolio-media' group by bucket_id;
select id,primary_color,secondary_color,background_color,text_color,accent_color,muted_text_color,surface_color
from public.site_settings where id=1;
commit;
