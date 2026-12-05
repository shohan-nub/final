import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdtemp,readFile,writeFile,mkdir,rm,symlink,lstat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path,{extname} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {registerHooks} from 'node:module';
import test from 'node:test';
import ts from 'typescript';
const nativeNext=new URL('../node_modules/next/server.js',import.meta.url).href;
registerHooks({resolve(specifier,context,next){
 if(specifier==='server-only')return{url:'data:text/javascript,',shortCircuit:true};
 if(specifier==='@/db')return{url:'data:text/javascript,export const getDatabase=()=>{throw Error("Unexpected DB access")}',shortCircuit:true};
 if(specifier==='next/server')return{url:nativeNext,shortCircuit:true};
 if(specifier.startsWith('@/'))return next(new URL('../src/'+specifier.slice(2)+'.ts',import.meta.url).href,context);
 if(specifier.startsWith('.')&&!extname(specifier)&&context.parentURL?.endsWith('.ts'))return next(specifier+'.ts',context);
 return next(specifier,context);
},load(url,context,next){if(!url.endsWith('.ts'))return next(url,context);return{format:'module',source:ts.transpileModule(readFileSync(new URL(url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText,shortCircuit:true}}});
const core=await import('../src/lib/backend/filesystem-core.ts');
const {serveUploadedMedia,mediaRange}=await import('../src/lib/backend/media-serving.ts');
const {storeUpload}=await import('../src/lib/backend/media-upload.ts');
const {uploadStorageStatus,uploadsVerified}=await import('../src/lib/backend/filesystem-storage.ts');
const {mediaStorage}=await import('../src/lib/backend/storage.ts');
const hash=body=>createHash('sha256').update(body).digest('hex');
async function temporary(run){const root=await mkdtemp(path.join(tmpdir(),'portfolio-media-test-'));try{return await run({root,mode:'development'})}finally{const resolved=path.resolve(root),base=path.resolve(tmpdir());assert.ok(resolved.startsWith(base+path.sep));await rm(resolved,{recursive:true,force:true})}}
const key=()=>`portfolio-media/${randomUUID()}/photo.png`;
const body=Buffer.from('filesystem fixture bytes');
const record=(key,overrides={})=>({id:key.split('/')[1],kind:'image',sourceKind:'uploaded',storageKey:key,publicPath:core.filesystemPublicUrl(key),mimeType:'image/png',byteSize:body.length,visibility:'public',status:'ready',...overrides});

test('production has no fallback directory; development is separate and rejects relative overrides',()=>{
 assert.equal(core.filesystemConfiguration({NODE_ENV:'production'}),null);
 assert.equal(core.filesystemConfiguration({NODE_ENV:'production',MEDIA_LOCAL_STORAGE_DIR:path.resolve('dev-only')}),null);
 assert.equal(core.filesystemConfiguration({NODE_ENV:'development',MEDIA_LOCAL_STORAGE_DIR:'relative'}),null);
 assert.equal(core.filesystemConfiguration({NODE_ENV:'development',MEDIA_LOCAL_STORAGE_DIR:''}).root,path.resolve('.local-media'));
});
test('local filesystem preparation verifies actual writes/reads and preserves its original canary',async()=>temporary(async config=>{
 await core.prepareFilesystem(config);const canary=await readFile(path.join(config.root,'.verification/canary'));
 const result=await core.checkFilesystem(config);assert.equal(result.ready,true);assert.equal(result.readWriteVerified,true);assert.equal(result.restartVerified,false);assert.equal(result.redeployVerified,false);
 await core.prepareFilesystem(config);assert.deepEqual(await readFile(path.join(config.root,'.verification/canary')),canary);
}));
test('local files and canary survive a second Node process, without claiming Hostinger persistence',async()=>temporary(async config=>{
 await core.prepareFilesystem(config);const item=key(),adapter=core.filesystemAdapter(config);await adapter.put(item,body,'image/png',hash(body));
 const source=`import{checkFilesystem,filesystemAdapter}from ${JSON.stringify(new URL('../src/lib/backend/filesystem-core.ts',import.meta.url).href)};const config=${JSON.stringify(config)};if(!(await checkFilesystem(config)).ready)process.exit(1);await filesystemAdapter(config).verify(${JSON.stringify(item)},${body.length},${JSON.stringify(hash(body))});console.log('READ_VERIFIED');`;
 const child=spawnSync(process.execPath,['--input-type=module','-e',source],{encoding:'utf8'});assert.equal(child.status,0,child.stderr);assert.ok(child.stdout.includes('READ_VERIFIED'));
}));
test('corrupt or missing persistence canary fails verification without replacing it',async()=>temporary(async config=>{
 await core.prepareFilesystem(config);const target=path.join(config.root,'.verification/canary');await writeFile(target,'corrupt');
 await assert.rejects(core.checkFilesystem(config));await assert.rejects(core.prepareFilesystem(config));assert.equal(await readFile(target,'utf8'),'corrupt');
}));
test('deployment directories and symlink roots cannot be upload roots',async()=>temporary(async config=>{
 for(const name of ['public','public_html','hbuilds','.next']){const root=path.join(config.root,name);await mkdir(root);await assert.rejects(core.validateStorageRoot({...config,root}));}
 const real=path.join(config.root,'real'),alias=path.join(config.root,'alias');await mkdir(real);await symlink(real,alias,process.platform==='win32'?'junction':'dir');await assert.rejects(core.validateStorageRoot({...config,root:alias}));
}));
test('safe keys, exclusive writes and checksum verification prevent traversal and overwrites',async()=>temporary(async config=>{
 const adapter=core.filesystemAdapter(config),item=key();await adapter.put(item,body,'image/png',hash(body));await adapter.verify(item,body.length,hash(body));
 await assert.rejects(adapter.put(item,Buffer.from('replacement'),'image/png',hash(Buffer.from('replacement'))));
 await adapter.verify(item,body.length,hash(body));await assert.rejects(adapter.verify(item,body.length,'0'.repeat(64)));
 for(const bad of ['../secret','portfolio-media/../photo.png',`portfolio-media/${randomUUID()}/bad.svg`,item+'?token=bad',item.replace('photo.png','nested/photo.png')])assert.throws(()=>adapter.publicUrl(bad));
}));
test('symlink object directories cannot redirect uploads outside the storage root',async()=>temporary(async config=>{
 const outside=path.join(config.root,'outside'),objects=path.join(config.root,'objects');await mkdir(outside);await symlink(outside,objects,process.platform==='win32'?'junction':'dir');
 await assert.rejects(core.filesystemAdapter(config).put(key(),body,'image/png',hash(body)));assert.equal((await lstat(outside)).isDirectory(),true);
}));
test('failed database persistence removes only the newly written filesystem object',async()=>temporary(async config=>{
 let storedKey;const adapter=core.filesystemAdapter(config),provider={...adapter,async put(...args){storedKey=args[0];return adapter.put(...args)}};
 await assert.rejects(storeUpload({name:'photo.png',mimeType:'image/png',size:body.length,body,width:1,height:1,kind:'image',sha256:hash(body)},'test-actor',{storage:async()=>provider,save:async()=>{throw Error('private database diagnostic')}}));
 await assert.rejects(core.openStoredFile(config,storedKey));
}));
test('private, pending, deleted and mismatched database media never open a file',async()=>{
 const item=key(),asset=record(item),request=new Request('https://example.invalid'+asset.publicPath);let opened=0;
 for(const patch of [{visibility:'private'},{status:'pending'},{status:'deleted'},{status:'quarantined'},{sourceKind:'local'},{storageKey:'../secret'},{publicPath:'/other'},{mimeType:'text/html'}]){
  const response=await serveUploadedMedia(request,asset.id,'photo.png',{lookup:async()=>({...asset,...patch}),openFile:async()=>{opened++;throw Error()}});assert.equal(response.status,404);assert.match(response.headers.get('cache-control'),/no-store/);
 }assert.equal(opened,0);
});
test('public image GET and HEAD stream verified files with secure non-cacheable headers',async()=>temporary(async config=>{
 const item=key(),asset=record(item);await core.filesystemAdapter(config).put(item,body,'image/png',hash(body));const deps={lookup:async()=>asset,openFile:key=>core.openStoredFile(config,key)};
 const response=await serveUploadedMedia(new Request('https://example.invalid'+asset.publicPath),asset.id,'photo.png',deps);
 assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'image/png');assert.equal(response.headers.get('x-content-type-options'),'nosniff');assert.match(response.headers.get('cache-control'),/no-store/);assert.deepEqual(Buffer.from(await response.arrayBuffer()),body);
 const head=await serveUploadedMedia(new Request('https://example.invalid'+asset.publicPath,{method:'HEAD'}),asset.id,'photo.png',deps);assert.equal(head.status,200);assert.equal(head.headers.get('content-length'),String(body.length));assert.equal((await head.arrayBuffer()).byteLength,0);
}));
test('video byte ranges support seeking, suffixes, clamping and invalid-range rejection',async()=>temporary(async config=>{
 const item=key().replace('photo.png','clip.mp4'),asset=record(item,{mimeType:'video/mp4',kind:'video'});await core.filesystemAdapter(config).put(item,body,'video/mp4',hash(body));const deps={lookup:async()=>asset,openFile:key=>core.openStoredFile(config,key)};
 for(const [range,expected]of [['bytes=2-5',body.subarray(2,6)],['bytes=-4',body.subarray(-4)],['bytes=2-999',body.subarray(2)]]){
  const response=await serveUploadedMedia(new Request('https://example.invalid'+asset.publicPath,{headers:{range}}),asset.id,'clip.mp4',deps);assert.equal(response.status,206);assert.equal(response.headers.get('accept-ranges'),'bytes');assert.deepEqual(Buffer.from(await response.arrayBuffer()),expected);
 }
 for(const range of ['bytes=999-','bytes=0-1,3-4','bytes=-0','bytes=9-1','bytes=9007199254740992-'])assert.equal((await serveUploadedMedia(new Request('https://example.invalid'+asset.publicPath,{headers:{range}}),asset.id,'clip.mp4',deps)).status,416);
 assert.equal(mediaRange('invalid',body.length),null);
}));
test('missing metadata/files and changed file size never leak content',async()=>temporary(async config=>{
 const item=key(),asset=record(item),request=new Request('https://example.invalid'+asset.publicPath);
 assert.equal((await serveUploadedMedia(request,asset.id,'photo.png',{lookup:async()=>undefined,openFile:async()=>{throw Error()}})).status,404);
 assert.equal((await serveUploadedMedia(request,asset.id,'photo.png',{lookup:async()=>{throw Error('private DB diagnostic')},openFile:async()=>{throw Error()}})).status,503);
 await core.filesystemAdapter(config).put(item,body,'image/png',hash(body));assert.equal((await serveUploadedMedia(request,asset.id,'photo.png',{lookup:async()=>({...asset,byteSize:999}),openFile:key=>core.openStoredFile(config,key)})).status,404);
}));
test('public URLs retain bundled assets, reject external hosting and validate upload keys',()=>{
 assert.equal(mediaStorage.publicUrl('/card5.mp4'),'/card5.mp4');assert.equal(mediaStorage.publicUrl('https://external.invalid/file.png'),null);assert.equal(mediaStorage.publicUrl('//external.invalid/file.png'),null);assert.equal(mediaStorage.publicUrl('/media/uploads/../secret'),null);
 const item=key();assert.equal(mediaStorage.publicUrl(core.filesystemPublicUrl(item)),core.filesystemPublicUrl(item));
});
test('production uploads stay disabled without a path or verified Hostinger lifecycle evidence',async()=>temporary(async config=>{
 const previous={NODE_ENV:process.env.NODE_ENV,MEDIA_STORAGE_DIR:process.env.MEDIA_STORAGE_DIR};try{
  process.env.NODE_ENV='production';delete process.env.MEDIA_STORAGE_DIR;assert.equal((await uploadStorageStatus()).enabled,false);assert.equal(uploadsVerified(),false);
  process.env.MEDIA_STORAGE_DIR=config.root;assert.equal((await uploadStorageStatus()).enabled,false);assert.equal(uploadsVerified(),false);
  await assert.rejects(core.verifyPersistenceEvent({...config,mode:'production'},'redeploy'));
 }finally{for(const[name,value]of Object.entries(previous))if(value===undefined)delete process.env[name];else process.env[name]=value}
}));
