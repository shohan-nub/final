"""Target-scoped repair runner. Credentials stay in child-process environment only."""
import hashlib
import json
import os
import re
import subprocess
import sys
import urllib.request
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

ROOT = Path(__file__).resolve().parent.parent
BACKUP = Path('E:/SparkLab-backups/supabase-production/20261126T225412+0600')
ARTIFACTS = BACKUP / 'repair-20261126180000'
MIGRATION = ROOT / 'supabase/migrations/20261126180000_production_repair.sql'
BIN = Path('C:/Program Files/PostgreSQL/18/bin')
TABLES = ['admin_profiles', 'site_settings', 'project_categories', 'projects', 'project_media']


def config():
    values = dict(os.environ)
    for line in (ROOT / '.env.local').read_text(encoding='utf-8-sig').splitlines():
        match = re.match(r'^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$', line)
        if match and not values.get(match[1]):
            raw = match[2].strip()
            values[match[1]] = raw[1:raw.rfind(raw[0])] if raw[:1] in ('"', "'") else re.split(r'\s+#', raw, maxsplit=1)[0].strip()
    return values


CONFIG = config()
URI = urlsplit(CONFIG['SPARKLAB_PRODUCTION_DATABASE_URL'])
assert URI.scheme in ('postgres', 'postgresql')
assert 'nfpvusozzjugclzbrbtw' in (URI.hostname or '') or 'nfpvusozzjugclzbrbtw' in unquote(URI.username or '')
assert URI.password and URI.hostname and URI.path.lstrip('/') == 'postgres'
ENV = dict(os.environ)
for key in ('PGSERVICE', 'PGSERVICEFILE'):
    ENV.pop(key, None)
TLS = parse_qs(URI.query).get('sslmode', ['require'])[0]
assert TLS in ('require', 'verify-ca', 'verify-full')
ENV.update(PGHOST=URI.hostname, PGPORT=str(URI.port or 5432), PGUSER=unquote(URI.username),
           PGPASSWORD=unquote(URI.password), PGDATABASE='postgres', PGSSLMODE=TLS,
           PGCONNECT_TIMEOUT='15', PGAPPNAME='sparklab-approved-production-repair')
for param, key in [('sslrootcert', 'PGSSLROOTCERT'), ('sslcert', 'PGSSLCERT'), ('sslkey', 'PGSSLKEY')]:
    if param in parse_qs(URI.query):
        ENV[key] = parse_qs(URI.query)[param][0]


def sql(query, readonly=True):
    env = dict(ENV, PGOPTIONS='-c default_transaction_read_only=' + ('on' if readonly else 'off'))
    result = subprocess.run([str(BIN / 'psql.exe'), '-X', '-w', '-qAt', '-v', 'ON_ERROR_STOP=1'],
                            input=query, capture_output=True, text=True, env=env, timeout=180)
    if result.returncode:
        # Query text never contains credentials; still redact all configured secret values.
        error = result.stderr
        for key, value in CONFIG.items():
            if value and any(word in key for word in ('PASSWORD', 'PASS', 'SECRET', 'KEY', 'URL')):
                error = error.replace(value, '[redacted]')
        error = error.replace(unquote(URI.password), '[redacted]')
        raise RuntimeError(error[:3000])
    return result.stdout.strip()


def auth_settings():
    request = urllib.request.Request(CONFIG['SUPABASE_URL'].rstrip('/') + '/auth/v1/settings',
                                    headers={'apikey': CONFIG['SUPABASE_PUBLISHABLE_KEY']})
    with urllib.request.urlopen(request, timeout=20) as response:
        settings = json.load(response)
    return {'disable_signup': settings.get('disable_signup'),
            'email_enabled': settings.get('external', {}).get('email'),
            'anonymous_enabled': settings.get('external', {}).get('anonymous_users')}


def verify_backup():
    report = json.loads((BACKUP / 'verification.json').read_text())
    archive = Path(report['backup_path'])
    assert report['status'] == 'verified' and archive.stat().st_size == report['size_bytes']
    assert hashlib.file_digest(archive.open('rb'), 'sha256').hexdigest() == report['sha256']
    result = subprocess.run([str(BIN / 'pg_restore.exe'), '--list', str(archive)], capture_output=True, text=True, timeout=30)
    assert result.returncode == 0
    for name in TABLES:
        assert re.search(r'\bTABLE DATA public ' + name + r'\s', result.stdout)
    return report['sha256']


def snapshot():
    queries = []
    for schema, table, order in [('public', name, '1') for name in TABLES] + [
            ('auth', 'users', '1'), ('auth', 'sessions', '1'), ('auth', 'refresh_tokens', '1'), ('storage', 'objects', '1')]:
        # Hash whole original rows on the server; never return user, session or object contents.
        row = "to_jsonb(t)-'theme_design'-'process_colors'-'visual_overrides'" if table == 'site_settings' else 'to_jsonb(t)'
        queries.append("'%s.%s',(SELECT jsonb_build_object('rows',count(*),'fingerprint',md5(coalesce(string_agg(row_value,E'\\n' ORDER BY row_value),''))) FROM (SELECT (%s)::text row_value FROM %s.%s t) hashed)" % (schema, table, row, schema, table))
    return json.loads(sql('BEGIN READ ONLY; SELECT jsonb_build_object(' + ','.join(queries) + '); ROLLBACK;'))


def metadata():
    query = """
    SELECT jsonb_build_object(
      'helper',pg_get_functiondef('public.is_admin()'::regprocedure),
      'policies',(SELECT jsonb_agg(to_jsonb(p)) FROM pg_policies p WHERE schemaname='public' OR (schemaname='storage' AND tablename='objects')),
      'grants',(SELECT jsonb_agg(jsonb_build_object('table',c.relname,'role',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE a.grantee::regrole::text END,'privilege',a.privilege_type,'grantable',a.is_grantable)) FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a WHERE c.relnamespace='public'::regnamespace),
      'defaults',(SELECT jsonb_agg(jsonb_build_object('type',d.defaclobjtype,'role',CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE a.grantee::regrole::text END,'privilege',a.privilege_type)) FROM pg_default_acl d CROSS JOIN LATERAL aclexplode(d.defaclacl) a WHERE d.defaclrole=current_user::regrole AND d.defaclnamespace='public'::regnamespace),
      'bucket',(SELECT jsonb_build_object('file_size_limit',file_size_limit,'allowed_mime_types',allowed_mime_types) FROM storage.buckets WHERE id='portfolio-media'),
      'columns',(SELECT jsonb_agg(to_jsonb(c)) FROM information_schema.columns c WHERE table_schema='public'),
      'constraints',(SELECT jsonb_agg(jsonb_build_object('table',conrelid::regclass::text,'name',conname,'definition',pg_get_constraintdef(oid))) FROM pg_constraint WHERE connamespace='public'::regnamespace),
      'indexes',(SELECT jsonb_agg(to_jsonb(i)) FROM pg_indexes i WHERE schemaname='public'));
    """
    return json.loads(sql('BEGIN READ ONLY;' + query + 'ROLLBACK;'))


def identifier(value):
    return 'PUBLIC' if value == 'PUBLIC' else '"' + value.replace('"', '""') + '"'


def rollback_file(meta):
    lines = ['-- EMERGENCY ACCESS ROLLBACK ONLY: restores original ACLs/policies, including legacy limitations.',
             '-- Prefer a forward fix. Keeps added columns, counters, data and migration history.',
             '-- Never restore the entire archive over live Production. Keep signup disabled.', 'BEGIN;']
    lines.append("DO $$DECLARE p record; BEGIN FOR p IN SELECT * FROM pg_policies WHERE (schemaname='public' AND tablename=ANY(ARRAY['admin_profiles','site_settings','project_categories','projects','project_media'])) OR (schemaname='storage' AND tablename='objects' AND policyname LIKE 'sparklab_%') LOOP EXECUTE format('DROP POLICY %I ON %I.%I',p.policyname,p.schemaname,p.tablename); END LOOP; END $$;")
    lines.append(meta['helper'].rstrip().rstrip(';') + ';')
    lines += ['REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC,anon,authenticated,service_role;',
              'GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;']
    for table in TABLES:
        lines.append('REVOKE ALL ON public.' + table + ' FROM PUBLIC,anon,authenticated,service_role;')
        columns = [c['column_name'] for c in meta['columns'] if c['table_name'] == table]
        if table == 'site_settings':
            columns += ['theme_design', 'process_colors', 'visual_overrides']
        lines.append('REVOKE ALL (' + ','.join(identifier(c) for c in columns) + ') ON public.' + table + ' FROM PUBLIC,anon,authenticated,service_role;')
    for grant in meta['grants'] or []:
        if grant['role'] in ('PUBLIC','anon','authenticated','service_role') and grant['table'] in TABLES:
            lines.append('GRANT ' + grant['privilege'] + ' ON public.' + grant['table'] + ' TO ' + identifier(grant['role']) + (' WITH GRANT OPTION' if grant['grantable'] else '') + ';')
    for kind in ('TABLES', 'FUNCTIONS', 'SEQUENCES'):
        lines.append('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON ' + kind + ' FROM PUBLIC,anon,authenticated,service_role;')
    for grant in meta['defaults'] or []:
        if grant['role'] in ('PUBLIC','anon','authenticated','service_role'):
            kind = {'r':'TABLES','f':'FUNCTIONS','S':'SEQUENCES'}[grant['type']]
            lines.append('ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ' + grant['privilege'] + ' ON ' + kind + ' TO ' + identifier(grant['role']) + ';')
    for policy in meta['policies'] or []:
        if policy['schemaname'] != 'public':
            continue
        statement = 'CREATE POLICY ' + identifier(policy['policyname']) + ' ON public.' + identifier(policy['tablename']) + ' AS ' + policy['permissive'] + ' FOR ' + policy['cmd'] + ' TO ' + ','.join(identifier(r) for r in policy['roles'])
        if policy['qual']:
            statement += ' USING (' + policy['qual'] + ')'
        if policy['with_check']:
            statement += ' WITH CHECK (' + policy['with_check'] + ')'
        lines.append(statement + ';')
    limit = meta['bucket']['file_size_limit']
    types = meta['bucket']['allowed_mime_types']
    mime_sql = 'NULL' if types is None else 'ARRAY[' + ','.join("'"+t.replace("'","''")+"'" for t in types) + ']'
    lines += ["UPDATE storage.buckets SET file_size_limit=" + ('NULL' if limit is None else str(limit)) + ',allowed_mime_types=' + mime_sql + " WHERE id='portfolio-media';",
              'REVOKE ALL ON FUNCTION public.consume_contact_rate_limit(text,text) FROM PUBLIC,anon,authenticated,service_role;',
              "NOTIFY pgrst,'reload schema';", 'COMMIT;']
    (ARTIFACTS / 'emergency-access-rollback.sql').write_text('\n'.join(lines)+'\n', encoding='utf-8')


def checks():
    return json.loads(sql("""BEGIN READ ONLY;
    SELECT jsonb_build_object(
      'rls_enabled',(SELECT bool_and(relrowsecurity) FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind='r'),
      'destructive_privileges_absent',(SELECT bool_and(NOT has_table_privilege(r,c.oid,p)) FROM pg_class c CROSS JOIN unnest(ARRAY['anon','authenticated','service_role']) r CROSS JOIN unnest(ARRAY['TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p WHERE c.relnamespace='public'::regnamespace AND c.relkind='r'),
      'profile_dependency_absent',(SELECT NOT prosecdef AND position('admin_profiles' IN prosrc)=0 FROM pg_proc WHERE oid='public.is_admin()'::regprocedure),
      'limiter_server_only',has_function_privilege('service_role','public.consume_contact_rate_limit(text,text)','EXECUTE') AND NOT has_function_privilege('anon','public.consume_contact_rate_limit(text,text)','EXECUTE') AND NOT has_function_privilege('authenticated','public.consume_contact_rate_limit(text,text)','EXECUTE'),
      'bucket_private',(SELECT NOT public FROM storage.buckets WHERE id='portfolio-media'),
      'theme_default_og',(SELECT column_default='''og''::text' FROM information_schema.columns WHERE table_schema='public' AND table_name='site_settings' AND column_name='theme_design'));
    ROLLBACK;"""))


def main():
    mode = sys.argv[1]
    backup_hash = verify_backup()
    ARTIFACTS.mkdir(exist_ok=True)
    source_file = ARTIFACTS / 'source-snapshot.json'
    migration = MIGRATION.read_text(encoding='utf-8')
    migration_hash = hashlib.sha256(migration.encode()).hexdigest()
    if mode == 'inspect':
        assert not source_file.exists(), 'Baseline already exists; do not overwrite it'
        source_file.write_text(json.dumps(snapshot(),indent=2)+'\n')
        meta = metadata()
        (ARTIFACTS / 'live-schema-before.json').write_text(json.dumps(meta,indent=2)+'\n')
        rollback_file(meta)
        print(json.dumps({'status':'baseline_captured','backup_sha256':backup_hash,'auth':auth_settings(),'artifact_directory':str(ARTIFACTS)}))
    elif mode == 'prepare-rollback':
        rollback_file(json.loads((ARTIFACTS / 'live-schema-before.json').read_text()))
        print('Emergency rollback regenerated from the preserved baseline; no database changes.')
    elif mode in ('dry-run','apply'):
        if mode == 'apply':
            rehearsed = json.loads((ARTIFACTS / 'dry-run-result.json').read_text())
            assert rehearsed['migration_sha256'] == migration_hash, 'Migration changed after dry run'
            fixture = json.loads((ROOT / 'test-artifacts/database-results.json').read_text())
            assert len(fixture['results']) >= 7, 'Fixture and rollback checks must pass first'
        original = json.loads(source_file.read_text())
        assert snapshot() == original, 'Original data changed since inspection; inspect drift first'
        settings = auth_settings()
        assert settings['disable_signup'] is True and settings['email_enabled'] is True and settings['anonymous_enabled'] is False
        history = """CREATE SCHEMA IF NOT EXISTS supabase_migrations;
        REVOKE ALL ON SCHEMA supabase_migrations FROM PUBLIC,anon,authenticated,service_role;
        CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations(version text PRIMARY KEY, statements text[], name text);
        INSERT INTO supabase_migrations.schema_migrations(version,statements,name)
        VALUES ('20261126180000',ARRAY[$sparklab_record$""" + migration + "$sparklab_record$],'production_repair') ON CONFLICT(version) DO NOTHING;"
        assert '$sparklab_record$' not in migration
        script = 'BEGIN;\n' + migration + '\n' + history
        if mode == 'dry-run':
            script += '\n' + migration + '\nROLLBACK;'
        else:
            script += '\nCOMMIT;'
        sql(script, readonly=False)
        assert snapshot() == original, 'Original data preservation check failed'
        result = {'status':mode+'_passed','migration_sha256':migration_hash,'original_data_unchanged':True,'signup_disabled':True}
        if mode == 'apply':
            result['checks'] = checks()
            assert all(result['checks'].values())
        (ARTIFACTS / (mode+'-result.json')).write_text(json.dumps(result,indent=2)+'\n')
        print(json.dumps(result))
    elif mode == 'verify-limiter':
        before = sql('BEGIN READ ONLY; SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY key),\'[]\'::jsonb) FROM public.contact_request_limits t; ROLLBACK;')
        outcomes = json.loads(sql("BEGIN; SET LOCAL ROLE service_role; SELECT json_agg(public.consume_contact_rate_limit(repeat('c',64),NULL)) FROM generate_series(1,6); ROLLBACK;", readonly=False))
        assert outcomes == [True, True, True, True, True, False], 'Live limiter admission check failed'
        after = sql('BEGIN READ ONLY; SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY key),\'[]\'::jsonb) FROM public.contact_request_limits t; ROLLBACK;')
        assert before == after, 'Rolled-back limiter test changed technical counters'
        result = {'live_service_role_admissions':outcomes,'all_test_counter_writes_rolled_back':True,'emails_sent':0}
        (ARTIFACTS / 'live-limiter-verification.json').write_text(json.dumps(result,indent=2)+'\n')
        print(json.dumps(result))
    elif mode == 'verify':
        result = {'checks':checks(),'original_data_unchanged':snapshot()==json.loads(source_file.read_text()),'auth':auth_settings()}
        (ARTIFACTS / 'final-database-verification.json').write_text(json.dumps(result,indent=2)+'\n')
        print(json.dumps(result))
        assert all(result['checks'].values()) and result['original_data_unchanged']
    else:
        raise ValueError('Use inspect, dry-run, apply or verify')


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        if isinstance(error, (RuntimeError, AssertionError)):
            print(str(error) or 'Verification assertion failed', file=sys.stderr)
        else:
            print('Operation failed; diagnostics withheld to protect credentials ('+type(error).__name__+')', file=sys.stderr)
        sys.exit(1)
