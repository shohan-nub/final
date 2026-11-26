// Final read-only verification against the fresh functional-test baseline.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {execFile} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {createClient} from "@supabase/supabase-js";
const dir=resolve(process.env.SPARKLAB_FUNCTIONAL_DIR);
const baseline=JSON.parse(await readFile(join(dir,"baseline.json"),"utf8"));
const originalHashes=JSON.parse(await readFile(join(dir,"original-media-sha256.json"),"utf8"));
assert.equal(new URL(process.env.SUPABASE_URL).hostname,"nfpvusozzjugclzbrbtw.supabase.co");
const server=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SECRET_KEY,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
const results=[];
try{
 const hashes={};
 for(let offset=0;offset<baseline.objects.length;offset+=4){await Promise.all(baseline.objects.slice(offset,offset+4).map(async object=>{
   const {data,error}=await server.storage.from("portfolio-media").download(object.name,{cacheNonce:"final-functional-preservation"},{cache:"no-store",signal:AbortSignal.timeout(180000)});
   assert.equal(error,null,"Original object could not be read");
   const bytes=Buffer.from(await data.arrayBuffer());
   hashes[object.name]={bytes:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex")};
 }));}
 assert.deepEqual(hashes,originalHashes);
 results.push({feature:"All original Storage payloads unchanged",result:"Passed",evidence:{files:62,authenticatedReads:true,cacheBypassed:true,sha256Matches:true}});
 const report=await new Promise((done,fail)=>{
  const script="import sys,runpy,json;sys.dont_write_bytecode=True;m=runpy.run_path('scripts/production-db.py',run_name='functional_final');print(json.dumps({'snapshot':m['snapshot'](),'settings':json.loads(m['sql']('BEGIN READ ONLY; SELECT to_jsonb(s) FROM public.site_settings s WHERE id=1; ROLLBACK;')),'checks':m['checks'](),'auth':m['auth_settings'](),'backup_sha256':m['verify_backup']()}))";
  execFile("python",["-c",script],{windowsHide:true,maxBuffer:2_000_000},(error,out)=>error?fail(new Error("Read-only database verification failed")):done(JSON.parse(out)));
 });
 assert.deepEqual(report.snapshot,baseline.snapshot);
 assert.deepEqual(report.settings,baseline.settings);
 assert.ok(Object.values(report.checks).every(Boolean));
 assert.equal(report.auth.disable_signup,true);assert.equal(report.auth.email_enabled,true);assert.equal(report.auth.anonymous_enabled,false);
 assert.equal(report.backup_sha256,"e0d8cd5512be1ee9c103fac76730aea945c8ba4103263a9029a672f945a0acf6");
 results.push({feature:"Exact original settings, projects, categories, media, users and sessions restored",result:"Passed",evidence:{allOriginalFingerprintsMatch:true,appearanceAndVisualOverridesMatchExactly:true,users:report.snapshot['auth.users'].rows,sessions:report.snapshot['auth.sessions'].rows,refreshTokens:report.snapshot['auth.refresh_tokens'].rows,objects:report.snapshot['storage.objects'].rows}});
 results.push({feature:"Final Production security and verified backup",result:"Passed",evidence:{...report.checks,...report.auth,backupSha256:report.backup_sha256}});
 await writeFile(join(dir,"final-media-sha256.json"),JSON.stringify(hashes,null,2));
 await writeFile(join(dir,"final-preservation-results.json"),JSON.stringify({results},null,2));
 console.log("PASS all 62 original payloads, exact global settings, original data/users/sessions and verified backup");
}catch(error){results.push({feature:"Final preservation verification",result:"Failed",error:String(error.message)});await writeFile(join(dir,"final-preservation-results.json"),JSON.stringify({results},null,2));console.error("FAIL final preservation verification",error.name);process.exitCode=1;}
