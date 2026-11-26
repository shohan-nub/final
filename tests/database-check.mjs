import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
const exec = promisify(execFile);
const artifacts = resolve("test-artifacts");
const directory = join(artifacts, "postgres-fixture-" + Date.now());
await mkdir(artifacts, { recursive: true });
const bin = process.env.PG_BIN || (process.platform === "win32" ? "C:/Program Files/PostgreSQL/18/bin" : "");
const executable = name => bin ? join(bin, name + (process.platform === "win32" ? ".exe" : "")) : name;
const listener = createServer();
await new Promise(resolve => listener.listen(0, "127.0.0.1", resolve));
const port = listener.address().port;
await new Promise(resolve => listener.close(resolve));
const connection = ["-h", "127.0.0.1", "-p", String(port), "-U", "sparklab_fixture", "-d", "postgres", "-X", "-v", "ON_ERROR_STOP=1", "-qAt"];
async function sql(query) {
  return await new Promise((resolve, reject) => {
    const child = execFile(executable("psql"), connection, { windowsHide: true, maxBuffer: 2_000_000 }, (error, stdout, stderr) => error ? reject(new Error(stderr)) : resolve(stdout.replace(/\r\n/g, "\n").trim()));
    child.stdin.end(query);
  });
}
const results = [];
let started = false;
try {
  await exec(executable("initdb"), ["-D", directory, "-U", "sparklab_fixture", "--auth=trust", "--encoding=UTF8", "--no-locale"], { windowsHide: true });
  execFileSync(executable("pg_ctl"), ["-D", directory, "-l", join(directory, "server.log"), "-o", `-h 127.0.0.1 -p ${port} -F`, "-w", "start"], { windowsHide: true, stdio: "ignore", timeout: 30000 });
  started = true;
  await sql(`
    create role postgres nologin;
    create role supabase_admin nologin;
    create role anon nologin nobypassrls;
    create role authenticated nologin nobypassrls;
    create role service_role nologin nobypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable security invoker as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create function auth.jwt() returns jsonb language sql stable security invoker as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
    create function auth.role() returns text language sql stable security invoker as $$select auth.jwt()->>'role'$$;
    grant usage on schema auth to anon, authenticated, service_role;
    create schema storage;
    create table storage.buckets(id text primary key, public boolean not null, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(bucket_id text not null, name text not null, primary key(bucket_id,name));
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon, authenticated, service_role;
    grant select,insert,update,delete on storage.objects to authenticated;
    insert into storage.buckets(id,public) values ('portfolio-media',false);
  `);
  const backup = process.env.SPARKLAB_TEST_BACKUP || "E:/SparkLab-backups/supabase-production/20261126T225412+0600/nfpvusozzjugclzbrbtw-postgres.dump";
  const restored = await exec(executable("pg_restore"), ["--schema=public", "--schema-only", "--no-owner", "--file=-", backup], { windowsHide: true, maxBuffer: 2_000_000 });
  // Supabase-only column tracking metadata is unsupported by stock PostgreSQL;
  // omit it only from the local fixture, retaining the original verified archive.
  await sql(restored.stdout.replace(/^CREATE SCHEMA public;\r?\n/m, "").replace(/^ALTER TABLE ONLY public\.[^\n]+ SET \(pg_attver=\d+\);\r?\n/gm, ""));
  const data = await exec(executable("pg_restore"), ["--schema=public", "--data-only", "--file=-", backup], { windowsHide: true, maxBuffer: 2_000_000 });
  await sql(data.stdout);
  await sql(`
    insert into auth.users values ('30000000-0000-0000-0000-000000000001'),('30000000-0000-0000-0000-000000000002');
    insert into public.admin_profiles(user_id,active) values ('30000000-0000-0000-0000-000000000001',false);
    insert into public.project_categories(id,slug,name) values ('10000000-0000-0000-0000-000000000001','web','Web');
    insert into public.projects(id,category_id,slug,title,cover_path,cover_alt,published_at) values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','published','Published','published.webp','Published cover',now()),('20000000-0000-0000-0000-000000000002',null,'draft','Draft',null,null,null);
    insert into public.project_media(project_id,kind,storage_path,alt_text) values ('20000000-0000-0000-0000-000000000001','image','published.webp','Published image'),('20000000-0000-0000-0000-000000000002','image','draft.webp','Draft image');
    insert into storage.objects values ('portfolio-media','card5.mp4');
    alter default privileges in schema public grant truncate,references,trigger,maintain on tables to anon,authenticated,service_role;
  `);
  const snapshot = () => sql("select jsonb_build_object('profiles',(select jsonb_agg(to_jsonb(a)) from public.admin_profiles a),'projects',(select jsonb_agg(to_jsonb(p) order by id) from public.projects p),'categories',(select jsonb_agg(to_jsonb(c) order by id) from public.project_categories c),'media',(select jsonb_agg(to_jsonb(m) order by id) from public.project_media m),'settings',(select to_jsonb(s)-'theme_design'-'process_colors'-'visual_overrides' from public.site_settings s where id=1),'objects',(select jsonb_agg(to_jsonb(o)) from storage.objects o))::text;");
  const original = await snapshot();
  const migration = await readFile("supabase/migrations/20261126180000_production_repair.sql", "utf8");
  await sql("begin;\n" + migration + "\ncommit;");
  await sql("begin;\n" + migration + "\ncommit;");
  assert.equal(await snapshot(), original);
  results.push("Migration executes twice and preserves all seeded records and original objects");
  assert.equal(await sql("set role anon;select count(*) from public.projects;select count(*) from public.project_media;select count(*) from public.site_settings;select theme_design from public.site_settings where id=1;"), "1\n1\n1\nog");
  await assert.rejects(sql("set role anon;insert into public.projects(slug,title) values ('forbidden','Forbidden');"), /permission denied/);
  await assert.rejects(sql("set role anon;select public.consume_contact_rate_limit(repeat('a',64),null);"), /permission denied/);
  results.push("Anonymous reads expose published records only; anonymous writes and limiter execution are denied");
  const session = id => `begin;set local role authenticated;select set_config('request.jwt.claim.sub','${id}',true);select set_config('request.jwt.claims','{"role":"authenticated","is_anonymous":false}',true);`;
  for (const id of ["30000000-0000-0000-0000-000000000001", "30000000-0000-0000-0000-000000000002"]) {
    await sql(session(id) + `
      insert into public.projects(slug,title) values ('manual-user-test','Created');
      update public.projects set title='Updated' where slug='manual-user-test';
      update public.site_settings set theme_design='modern',process_colors='{"research":{"background":"#ffffff"}}',visual_overrides='{"creative-showreel":{"external":"https://example.test/video.mp4"}}' where id=1;
      insert into storage.objects values ('portfolio-media','site-visuals/creative-showreel/00000000-0000-0000-0000-000000000001.mp4');
      delete from storage.objects where name='site-visuals/creative-showreel/00000000-0000-0000-0000-000000000001.mp4';
      delete from storage.objects where name='card5.mp4';
      do $verify$ begin
        if not exists (select 1 from storage.objects where bucket_id='portfolio-media' and name='card5.mp4') then
          raise exception 'Original Storage object was incorrectly deleted';
        end if;
        if not exists (select 1 from public.site_settings where id=1 and theme_design='modern' and process_colors->'research'->>'background'='#ffffff') then
          raise exception 'Authenticated appearance update did not persist';
        end if;
      end $verify$;
      delete from public.projects where slug='manual-user-test';
      rollback;
    `);
  }
  assert.equal(await snapshot(), original);
  results.push("Two simulated authenticated identities can manage projects, settings, Process Cards and generated Storage paths; original objects remain protected");
  assert.equal((await sql(`begin;set local role authenticated;select set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000003',true);select set_config('request.jwt.claims','{"role":"authenticated","is_anonymous":true}',true);select count(*) from public.projects;rollback;`)).split("\n").at(-1), "0");
  results.push("Anonymous Auth identities are excluded by authenticated management policies");
  assert.equal(await sql("select bool_and(not has_table_privilege(r, c.oid, p)) from pg_class c cross join unnest(array['anon','authenticated','service_role']) r cross join unnest(array['TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p where c.relnamespace='public'::regnamespace and c.relkind='r';"), "t");
  await assert.rejects(sql(session("30000000-0000-0000-0000-000000000001") + "delete from public.site_settings where id=1;rollback;"), /permission denied/);
  await assert.rejects(sql(session("30000000-0000-0000-0000-000000000001") + "update public.site_settings set id=1;rollback;"), /permission denied/);
  await assert.rejects(sql(session("30000000-0000-0000-0000-000000000001") + "update public.site_settings set process_colors='[]';rollback;"), /sparklab_process_colors_check/);
  await assert.rejects(sql(session("30000000-0000-0000-0000-000000000001") + "select public.consume_contact_rate_limit(repeat('a',64),null);rollback;"), /permission denied/);
  assert.equal(await sql("select not prosecdef and position('admin_profiles' in prosrc)=0 from pg_proc where oid='public.is_admin()'::regprocedure;"), "t");
  await assert.rejects(sql("set role service_role;select public.consume_contact_rate_limit('invalid',null);"), /Invalid rate-limit identity/);
  results.push("Destructive privileges removed; settings deletion/key edits, malformed appearance and ordinary JWT limiter execution denied; helper has no profile dependency");
  const outcomes = await Promise.all(Array.from({ length: 12 }, () => sql("set role service_role;select public.consume_contact_rate_limit(repeat('a',64),null);")));
  assert.equal(outcomes.filter(value => value === "t").length, 5);
  assert.equal(await sql("select hits from public.contact_request_limits where key='email:'||repeat('a',64);"), "5");
  results.push("Twelve concurrent limiter requests admit exactly five and persist exactly five email hits");
  const rollback = await readFile("E:/SparkLab-backups/supabase-production/20261126T225412+0600/repair-20261126180000/emergency-access-rollback.sql", "utf8");
  await sql(rollback);
  assert.equal(await snapshot(), original);
  assert.equal(await sql("select prosecdef from pg_proc where oid='public.is_admin()'::regprocedure;"), "t");
  assert.equal(await sql("select count(*) from pg_policies where schemaname='public' and tablename<> 'contact_request_limits';"), "10");
  await sql("begin;\n" + migration + "\ncommit;");
  assert.equal(await snapshot(), original);
  results.push("Emergency access rollback restores legacy policies/helper without data loss; repair can then be reapplied");
  console.log(results.map(result => "PASS " + result).join("\n"));
} finally {
  if (started) execFileSync(executable("pg_ctl"), ["-D", directory, "-m", "fast", "-w", "stop"], { windowsHide: true, stdio: "ignore", timeout: 30000 });
  await writeFile(join(artifacts, "database-results.json"), JSON.stringify({ scope: "Public schema restored from verified Production backup into an isolated local PostgreSQL fixture; simulated claims, not Supabase password authentication", directory, results }, null, 2));
}
