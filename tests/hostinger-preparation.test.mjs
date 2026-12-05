import assert from 'node:assert/strict';
import test from 'node:test';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import {mkdtemp,lstat,rm} from 'node:fs/promises';
import path,{extname} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import ts from 'typescript';
const nativeNext=new URL('../node_modules/next/server.js',import.meta.url).href;
registerHooks({resolve(s,c,next){if(s==='server-only')return{url:'data:text/javascript,',shortCircuit:true};if(s==='@/db')return{url:'data:text/javascript,export const getDatabase=()=>{throw Error("Unexpected database access")}',shortCircuit:true};if(s==='next/server')return{url:nativeNext,shortCircuit:true};if(s.startsWith('@/'))return next(new URL('../src/'+s.slice(2)+'.ts',import.meta.url).href,c);if(s.startsWith('.')&&!extname(s)&&c.parentURL?.endsWith('.ts'))return next(s+'.ts',c);return next(s,c)},load(url,c,next){if(!url.endsWith('.ts'))return next(url,c);return{format:'module',source:ts.transpileModule(readFileSync(new URL(url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText,shortCircuit:true}}});
const core=await import('../src/lib/backend/filesystem-core.ts');
const{mediaSections}=await import('../src/lib/media-sections.mjs');
const{readUpload,validateUpload,storeUpload}=await import('../src/lib/backend/media-upload.ts');
const{serveUploadedMedia}=await import('../src/lib/backend/media-serving.ts');
const{storageDiagnostics,inspectApplicationStorage}=await import('../src/lib/backend/storage-diagnostics.ts');
const{AdminError}=await import('../src/lib/backend/admin.ts');
const png=await sharp({create:{width:8,height:6,channels:4,background:'#ff781e'}}).png().toBuffer();
async function temporary(run){const root=await mkdtemp(path.join(tmpdir(),'hostinger-preparation-'));try{return await run({mode:'development',root})}finally{assert.ok(path.resolve(root).startsWith(path.resolve(tmpdir())+path.sep));await rm(root,{recursive:true,force:true})}}

test('preparation creates five protected section directories without changing the canary',async()=>temporary(async config=>{
 await core.prepareFilesystem(config);
 for(const section of mediaSections)assert.equal((await lstat(path.join(config.root,'objects',section))).isDirectory(),true);
 assert.equal((await core.prepareFilesystem(config)).alreadyPrepared,true);
}));
test('all five section uploads use generated filenames and metadata keys while keeping public URLs stable',async()=>temporary(async config=>{
 await core.prepareFilesystem(config);const adapter=core.filesystemAdapter(config);
 for(const section of mediaSections){
  const request=new Request('https://example.invalid/api/admin/media/uploads',{method:'POST',headers:{'content-type':'image/png','x-file-name':'Windows%20original%20name.png','x-media-section':section},body:png});
  const input=await validateUpload(await readUpload(request));let metadata;
  const asset=await storeUpload(input,'test-owner',{storage:async()=>adapter,save:async row=>{metadata=row}});
  assert.ok(asset.storageKey.startsWith(section+'/'));assert.match(asset.storageKey.split('/').at(-1),/^[a-f0-9-]{36}\.png$/);assert.equal(asset.storageKey.includes('Windows'),false);assert.equal(metadata.storageKey,asset.storageKey);
  await adapter.verify(asset.storageKey,png.length,createHash('sha256').update(png).digest('hex'));
  const filename=asset.storageKey.split('/').at(-1),response=await serveUploadedMedia(new Request('https://example.invalid'+asset.publicPath),asset.id,filename,{lookup:async()=>asset,openFile:key=>core.openStoredFile(config,key)});
  assert.equal(response.status,200);assert.deepEqual(Buffer.from(await response.arrayBuffer()),png);
  assert.equal((await serveUploadedMedia(new Request('https://example.invalid'+asset.publicPath),asset.id,filename,{lookup:async()=>({...asset,visibility:'private'}),openFile:async()=>{throw Error('Private bytes must not open')}})).status,404);
 }
}));
test('unknown or traversal media sections are rejected before reading upload bytes',async()=>{
 for(const section of ['../public_html','unknown','projects/../../about','']){
  const request={headers:new Headers({'x-media-section':section}),body:{getReader(){throw Error('Body should not be read')}}};
  await assert.rejects(readUpload(request),error=>error.status===400);
 }
});
test('unsafe production preparation fails before creating deployment directories',async()=>temporary(async config=>{
 const target=path.join(config.root,'nodejs');await assert.rejects(core.prepareFilesystem({...config,root:target,mode:'production'}));await assert.rejects(lstat(target),error=>error.code==='ENOENT');
}));
test('diagnostics require owner authorization before inspecting or probing storage',async()=>{
 let inspected=0,prepared=0;
 const deps={requireAdmin:async()=>({role:'editor'}),configuration:()=>null,inspect:async()=>{inspected++;return{}},prepare:async()=>{prepared++},check:async()=>({}),readAdminJson:async()=>({operation:'probe'})};
 for(const probe of [false,true])assert.equal((await storageDiagnostics(new Request('https://example.invalid'),probe,deps)).status,403);
 assert.equal(inspected,0);assert.equal(prepared,0);
 const response=await storageDiagnostics(new Request('https://example.invalid'),true,{...deps,requireAdmin:async()=>{throw new AdminError(401,'Authentication required.')}});assert.equal(response.status,401);
});
test('owner GET is read-only; owner POST proves application-context read/write/delete without claiming production persistence',async()=>temporary(async config=>{
 let prepared=0,writeAuthorization=false;
 const deps={requireAdmin:async(_request,write)=>{writeAuthorization=write;return{role:'owner'}},configuration:()=>config,inspect:inspectApplicationStorage,prepare:async value=>{prepared++;await core.prepareFilesystem(value)},check:core.checkFilesystem,readAdminJson:async()=>({operation:'probe'})};
 const get=await storageDiagnostics(new Request('https://example.invalid'),false,deps);const info=(await get.json()).data;assert.equal(get.status,200);assert.equal(info.runtime.context,'APPLICATION_PROCESS');assert.equal(info.runtime.pid,process.pid);assert.equal(info.probePerformed,false);assert.equal(prepared,0);assert.equal(writeAuthorization,false);
 const post=await storageDiagnostics(new Request('https://example.invalid',{method:'POST'}),true,deps),result=(await post.json()).data;assert.equal(post.status,200);assert.equal(writeAuthorization,true);assert.equal(result.writeReadDeleteVerified,true);assert.equal(result.productionUploadsEnabled,false);assert.equal(result.restartVerified,false);assert.equal(result.redeployVerified,false);
}));
test('diagnostic probe refuses client-supplied paths and returns sanitized errors',async()=>{
 const deps={requireAdmin:async()=>({role:'owner'}),configuration:()=>null,inspect:async()=>({}),prepare:async()=>{throw Error('Must not prepare')},check:async()=>({}),readAdminJson:async()=>({operation:'probe',directory:'/arbitrary'})};
 assert.equal((await storageDiagnostics(new Request('https://example.invalid'),true,deps)).status,400);
 const rejected=await storageDiagnostics(new Request('https://example.invalid'),true,{...deps,readAdminJson:async()=>({operation:'probe'})}),body=await rejected.json();assert.equal(rejected.status,409);assert.equal(body.success,false);assert.equal(body.error.code,'STORAGE_PATH_NOT_CONFIGURED');
 const failed=await storageDiagnostics(new Request('https://example.invalid'),false,{...deps,inspect:async()=>{throw Error('private provider credentials')}});assert.equal(failed.status,503);assert.equal((await failed.text()).includes('private provider'),false);
});
