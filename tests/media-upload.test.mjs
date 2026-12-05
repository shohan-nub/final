import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {extname} from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import ts from 'typescript';
const nativeNext=new URL('../node_modules/next/server.js',import.meta.url).href;
registerHooks({resolve(specifier,context,next){
 if(specifier==='server-only')return{url:'data:text/javascript,',shortCircuit:true};
 if(specifier==='next/server')return{url:nativeNext,shortCircuit:true};
 if(specifier==='@/db')return{url:'data:text/javascript,export const getDatabase=()=>globalThis.__uploadDb;',shortCircuit:true};
 if(specifier.startsWith('@/'))return next(new URL('../src/'+specifier.slice(2)+'.ts',import.meta.url).href,context);
 if(specifier.startsWith('.')&&!extname(specifier)&&context.parentURL?.endsWith('.ts'))return next(specifier+'.ts',context);
 return next(specifier,context);
},load(url,context,next){if(!url.endsWith('.ts'))return next(url,context);return{format:'module',source:ts.transpileModule(readFileSync(new URL(url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText,shortCircuit:true}}});
globalThis.fetch=async()=>{throw Error('Unexpected network request')};
const {mediaUploadPolicy,validateUploadFile}=await import('../src/lib/media-upload-policy.ts');
const {readUpload,validateUpload,storeUpload,saveUpload,reserveUpload}=await import('../src/lib/backend/media-upload.ts');
const png=await sharp({create:{width:32,height:24,channels:4,background:'#ff781e'}}).png().toBuffer();
const request=(body=png,headers={})=>new Request('https://example.test/api/admin/media/uploads',{method:'POST',headers:{'content-type':'image/png','x-file-name':'new-photo.png',...headers},body});
test('file policy rejects executable/SVG files, mismatched extensions, zero sizes and oversized image/video files',()=>{
 for(const[name,type,size]of[['bad.svg','image/svg+xml',10],['bad.exe','image/png',10],['empty.png','image/png',0],['large.png','image/png',mediaUploadPolicy.imageBytes+1],['large.mp4','video/mp4',mediaUploadPolicy.videoBytes+1]])assert.ok(validateUploadFile(name,type,size));
 assert.equal(validateUploadFile('photo.PNG','image/png',png.length),null);assert.equal(validateUploadFile('clip.webm','video/webm',1024),null);
});
test('raw-body limits reject oversized declared and streamed uploads before concatenation',async()=>{
 await assert.rejects(readUpload(request(png,{'content-length':String(mediaUploadPolicy.imageBytes+1)})),e=>e.status===413);
 let cancelled=false;const fake={headers:new Headers({'content-type':'image/png','x-file-name':'large.png'}),body:{getReader(){return{async read(){return{done:false,value:{byteLength:mediaUploadPolicy.imageBytes+1}}},async cancel(){cancelled=true},releaseLock(){}}}}};
 await assert.rejects(readUpload(fake),e=>e.status===413);assert.equal(cancelled,true);
 await assert.rejects(readUpload(request(png,{'x-file-name':'%ZZ'})),e=>e.status===400);
});
test('real image signature and full decoding produce verified dimensions/hash and reject spoofed/corrupt files',async()=>{
 const result=await validateUpload(await readUpload(request()));assert.equal(result.width,32);assert.equal(result.height,24);assert.equal(result.sha256.length,64);assert.equal(result.kind,'image');
 await assert.rejects(validateUpload(await readUpload(request(Buffer.from('<script>bad</script>')))),e=>e.status===415);
 await assert.rejects(validateUpload(await readUpload(request(png.subarray(0,25)))),e=>[415,422].includes(e.status));
});
test('JPEG, WebP, GIF and AVIF contents are recognized and decoded',async()=>{
 for(const [format,mime,extension]of[['jpeg','image/jpeg','jpg'],['webp','image/webp','webp'],['gif','image/gif','gif'],['avif','image/avif','avif']]){
  const body=await sharp(png)[format]().toBuffer();const input=await readUpload(request(body,{'content-type':mime,'x-file-name':'photo.'+extension}));const verified=await validateUpload(input);assert.equal(verified.width,32);assert.equal(verified.height,24);
 }
});
test('an existing real MP4 is signature-validated without inventing video dimensions or duration',async()=>{
 const body=readFileSync(new URL('../public/card5.mp4',import.meta.url));const verified=await validateUpload({body,name:'clip.mp4',mimeType:'video/mp4',size:body.length});assert.equal(verified.kind,'video');assert.equal(verified.width,null);assert.equal(verified.height,null);assert.equal(verified.sha256.length,64);
});
test('successful Filesystem verification happens before metadata persistence; upload bytes never enter database values',async()=>{
 const input=await validateUpload(await readUpload(request())),calls=[];let stored;
 const asset=await storeUpload(input,'unit-actor',{storage:async()=>({publicUrl:key=>'https://cdn.example.invalid/'+key,async put(){calls.push('put')},async verify(){calls.push('verify')},async remove(){calls.push('remove')}}),save:async row=>{calls.push('db');stored=row}});
 assert.deepEqual(calls,['put','verify','db']);assert.equal(asset.status,'ready');assert.equal(asset.visibility,'public');assert.equal(stored.sourceKind,'uploaded');assert.equal(stored.byteSize,png.length);assert.ok(!Object.values(stored).some(v=>Buffer.isBuffer(v)));assert.equal(stored.uploadedBy,'unit-actor');
});
test('Filesystem and database failures never report success; only the new object is scheduled for cleanup',async()=>{
 const input=await validateUpload(await readUpload(request()));
 for(const failAt of ['put','verify','db']){const calls=[];const provider={publicUrl:key=>'https://cdn.example.invalid/'+key,async put(){calls.push('put');if(failAt==='put')throw Error('private provider details')},async verify(){calls.push('verify');if(failAt==='verify')throw Error('private details')},async remove(){calls.push('remove')}};
 await assert.rejects(storeUpload(input,'unit-actor',{storage:async()=>provider,save:async()=>{calls.push('db');if(failAt==='db')throw Error('private DB details')}}),e=>e.status===502&&!e.message.includes('private'));
 assert.equal(calls.at(-1),failAt==='put'?'put':'remove');if(failAt!=='db')assert.ok(!calls.includes('db'));
 }
});
test('media metadata and its audit event share one transaction; concurrency protection releases after processing',async()=>{
 let transactions=0;const rows=[];globalThis.__uploadDb={async transaction(fn){transactions++;await fn({insert(){return{async values(v){rows.push(v)}}}})}};
 await saveUpload({id:'unit-id',kind:'image',storageKey:'unit-key',mimeType:'image/png',byteSize:png.length,sha256:'0'.repeat(64)},'unit-actor','new-photo.png');
 assert.equal(transactions,1);assert.equal(rows.length,2);assert.equal(rows[1].action,'media.upload');assert.equal(rows[1].details.label,'new-photo.png');
 const release=reserveUpload('unit-user');assert.throws(()=>reserveUpload('other-user'),e=>e.status===429);release();reserveUpload('other-user')();
});
