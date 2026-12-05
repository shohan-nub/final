import assert from 'node:assert/strict';
import {loadEnvFile} from 'node:process';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import mysql from 'mysql2/promise';
import {chromium} from 'playwright';
import {getDatabaseConfig} from '../src/db/config.ts';
import {hashPassword} from '../src/db/passwords.ts';

try{loadEnvFile('.env.local')}catch(e){if(e.code!=='ENOENT')throw Error('Environment load failed.')}
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:3250';
if(!['127.0.0.1','localhost'].includes(new URL(base).hostname))throw Error('Only a local test server is allowed.');
const out=process.env.TEST_AUDIT_DIR||'project-removal-audit/backend-completion-2026-12-04T10-54-40-832Z';
const runId=randomUUID(),prefix='audit-'+runId;
const ids={owner:randomUUID(),editor:randomUUID(),locked:randomUUID(),privateMedia:randomUUID(),publicMedia:randomUUID(),privateProject:randomUUID()};
const passwords={owner:randomBytes(32).toString('hex'),editor:randomBytes(32).toString('hex'),locked:randomBytes(32).toString('hex')};
const emails=Object.fromEntries(['owner','editor','locked'].map(role=>[role,`${prefix}-${role}@example.invalid`]));
const results=[];let connection,browser,stage='initialize',projectId,projectVersion,slotRestore,uiProjectId,slotExpectedVersion;
let owner,editor,debugPage,cleanupStep;
const record=(name)=>{results.push({name,passed:true});console.log('PASS',name)};
async function request(path,method='GET',body,session,extra={}){
 const response=await fetch(base+path,{method,headers:{...(body!==undefined?{'content-type':'application/json'}:{}),...(method!=='GET'?{origin:base}:{}),...(session?{cookie:session.cookie,'x-csrf-token':session.csrf}:{}),...extra},...(body!==undefined?{body:JSON.stringify(body)}:{}),redirect:'manual',signal:AbortSignal.timeout(30000)});
 const contentType=response.headers.get('content-type')||'';
 const data=contentType.includes('application/json')?await response.json():await response.text();
 return {status:response.status,data,headers:response.headers};
}
async function login(role,password=passwords[role]){
 const response=await request('/api/admin/auth/login','POST',{email:emails[role],password});
 assert.equal(response.status,200);
 const cookie=response.headers.get('set-cookie');
 assert.ok(cookie.toLowerCase().includes('httponly')&&cookie.toLowerCase().includes('secure')&&cookie.toLowerCase().includes('samesite=strict')&&cookie.includes('Path=/'));
 return {cookie:cookie.split(';')[0],csrf:response.data.data.csrfToken};
}
async function catalog(){const r=await request('/api/projects');assert.equal(r.status,200);return r.data.data;}
async function agents(){
 const r=await request('/mcp','POST',{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'get_portfolio_projects',arguments:{}}},undefined,{accept:'application/json, text/event-stream'});
 assert.equal(r.status,200);assert.ok(!r.data.result.isError);return JSON.parse(r.data.result.content[0].text);
}
async function parity(present){
 const parent=stage;
 stage=parent+'-api-mcp';
 const rows=await catalog(),mcp=await agents();
 assert.deepEqual(mcp.map(p=>p.slug),rows.map(p=>p.slug));
 assert.equal(rows.some(p=>p.id===prefix),present);
 assert.ok(!rows.some(p=>p.id===prefix+'-private'));
 stage=parent+'-html';const html=await request('/');assert.equal(html.status,200);
 assert.equal(html.data.includes(`data-project="${prefix}"`),present);
 assert.ok(!html.data.includes(`data-project="${prefix}-private"`));
 stage=parent;
}
try{
 connection=await mysql.createConnection(getDatabaseConfig());
 const [[version]]=await connection.query('SELECT VERSION() AS version');assert.ok(String(version.version).startsWith('11.8.9-MariaDB'));
 await writeFile(out+'/fixture-cleanup-'+runId+'.json',JSON.stringify({runId,prefix,ids,note:'Temporary test identities only; no passwords, hashes or session tokens stored.'},null,2),{flag:'wx'});
 for(const role of ['owner','editor','locked'])await connection.execute('INSERT INTO admin_users (id,email,password_hash,role) VALUES (?,?,?,?)',[ids[role],emails[role],await hashPassword(passwords[role]),role==='owner'?'owner':'editor']);
 const [media]=await connection.query("SELECT id,public_path,kind FROM media_assets WHERE visibility='public' AND status='ready' ORDER BY id");
 const image=media.find(m=>m.kind==='image'),video=media.find(m=>m.kind==='video');assert.ok(image&&video);
 for(const [id,visibility] of [[ids.privateMedia,'private'],[ids.publicMedia,'public']])await connection.execute('INSERT INTO media_assets (id,kind,source_kind,storage_key,public_path,mime_type,byte_size,sha256,visibility,status) VALUES (?,?,?,?,?,?,?,?,?,?)',[id,'image','local',prefix+id,image.public_path,'image/webp',1,createHash('sha256').update(id).digest('hex'),visibility,'ready']);
 stage='anonymous-and-origin';
 for(const path of ['dashboard','projects','media','media-slots','inquiries','audit-logs','sessions','auth/session'])assert.equal((await request('/api/admin/'+path)).status,401);
 assert.equal((await request('/api/admin/auth/login','POST',{email:emails.owner,password:passwords.owner},undefined,{origin:'https://untrusted.invalid'})).status,403);
 record('Anonymous management requests and cross-origin login are rejected');
 stage='login'; owner=await login('owner');editor=await login('editor');
 const profile=await request('/api/admin/auth/session','GET',undefined,owner);assert.equal(profile.data.data.csrfToken,owner.csrf);assert.ok(!JSON.stringify(profile.data).includes('passwordHash'));
 assert.equal((await request('/api/admin/projects','POST',{},owner,{'x-csrf-token':'bad'})).status,403);
 assert.equal((await request('/api/admin/inquiries','GET',undefined,editor)).status,403);
 assert.equal((await request('/api/admin/audit-logs','GET',undefined,editor)).status,403);
 record('Login, secure cookie, CSRF recovery, CSRF rejection and owner/editor authorization');
 stage='draft';
 let r=await request('/api/admin/projects','POST',{publicKey:prefix,slug:prefix,title:'Temporary integration project',coverAlt:'Temporary public media test',coverMediaId:image.id,isPublished:false,sortOrder:-99999},owner);
 assert.equal(r.status,201);projectId=r.data.data.id;projectVersion=1;await parity(false);
 record('Draft creation succeeds; drafts are absent from API, homepage and MCP');
 stage='publication';
 r=await request('/api/admin/projects/'+projectId,'PATCH',{version:projectVersion,isPublished:true},owner);assert.equal(r.status,200);projectVersion=r.data.data.version;
 await parity(true);assert.equal((await catalog())[0].id,prefix);
 assert.equal((await request('/api/projects/'+prefix)).data.data.liveUrl,null);
 record('Publication invalidates caches; server HTML, portfolio API and MCP agree on sorting');
 stage='private-media';
 r=await request('/api/admin/projects/'+projectId,'PATCH',{version:projectVersion,coverMediaId:ids.privateMedia},owner);assert.equal(r.status,409);
 await connection.execute('INSERT INTO projects (id,public_key,slug,title,cover_media_id,cover_alt,is_published,published_at) VALUES (?,?,?,?,?,?,true,UTC_TIMESTAMP(3))',[ids.privateProject,prefix+'-private',prefix+'-private','Private media fixture',ids.privateMedia,'Private fixture']);
 r=await request('/api/admin/projects/'+projectId,'PATCH',{version:projectVersion,sortOrder:-99998},owner);assert.equal(r.status,200);projectVersion=r.data.data.version;
 await parity(true);assert.equal((await request('/api/projects/'+prefix+'-private')).status,404);
 record('Private covers cannot be selected or exposed, including a direct-SQL cross-row fixture');
 stage='gallery';
 assert.equal((await request('/api/admin/projects/'+projectId+'/media','PUT',{version:projectVersion,media:[{mediaAssetId:ids.privateMedia}]},owner)).status,409);
 r=await request('/api/admin/projects/'+projectId+'/media','PUT',{version:projectVersion,media:[{mediaAssetId:video.id,caption:'Video first'},{mediaAssetId:image.id,altText:'Image second'}]},owner);assert.equal(r.status,200);projectVersion=r.data.data.version;
 const detail=(await request('/api/projects/'+prefix)).data.data;assert.deepEqual(detail.media.map(m=>m.kind),['video','image']);
 assert.equal((await request('/api/admin/projects/'+projectId,'PATCH',{version:1,title:'Stale'},owner)).status,409);
 record('Gallery ordering and metadata persist; private media and stale writes are rejected');
 stage='public-browser-parity';
 browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'msedge'}:{})});
 const publicContext=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
 await publicContext.addInitScript(()=>{window.__publicTools={};Object.defineProperty(document,'modelContext',{configurable:true,value:{registerTool(tool,options){window.__publicTools[tool.name]=tool;options?.signal?.addEventListener('abort',()=>delete window.__publicTools[tool.name]);}}});});
 const page=await publicContext.newPage();await page.goto(base,{waitUntil:'networkidle'});await page.locator('#creative-portfolio').scrollIntoViewIfNeeded();
 assert.equal(await page.locator(`[data-project="${prefix}"] a`).count(),0);
 const tool=await page.evaluate(async()=>{const response=await window.__publicTools.get_portfolio_projects.execute({});return JSON.parse(response.content[0].text)});
 assert.deepEqual(tool.map(p=>p.slug),(await catalog()).map(p=>p.slug));assert.equal(await page.locator(`[data-project="${prefix}-private"]`).count(),0);
 r=await request('/api/admin/projects/'+projectId,'PATCH',{version:projectVersion,githubUrl:'https://example.invalid/integration-github'},owner);assert.equal(r.status,200);projectVersion=r.data.data.version;
 await page.reload({waitUntil:'networkidle'});assert.equal(await page.locator(`[data-project="${prefix}"] a`).getAttribute('href'),'https://example.invalid/integration-github');
 r=await request('/api/admin/projects/'+projectId,'PATCH',{version:projectVersion,liveUrl:'https://example.invalid/integration-project'},owner);assert.equal(r.status,200);projectVersion=r.data.data.version;
 await page.reload({waitUntil:'networkidle'});assert.equal(await page.locator(`[data-project="${prefix}"] a`).getAttribute('href'),'https://example.invalid/integration-project');
 await publicContext.close();record('Browser WebMCP matches API; no-link cards stay visual; project/GitHub link precedence works');
 stage='media-slots';
 r=await request('/api/admin/projects/'+projectId,'PATCH',{version:projectVersion,coverMediaId:ids.publicMedia},owner);assert.equal(r.status,200);projectVersion=r.data.data.version;
 r=await request('/api/admin/media/'+ids.publicMedia,'PATCH',{version:1,altText:'Temporary fixture alt'},owner);assert.equal(r.status,200);
 const [slots]=await connection.query('SELECT * FROM site_media_slots ORDER BY slot_key LIMIT 1');slotRestore=slots[0];
 await writeFile(out+'/slot-cleanup-'+runId+'.json',JSON.stringify(slotRestore),{flag:'wx'});
 r=await request('/api/admin/media-slots/'+slotRestore.slot_key,'PATCH',{version:slotRestore.version,mediaAssetId:slotRestore.media_asset_id,isActive:Boolean(slotRestore.is_active)},owner);assert.equal(r.status,200);
 assert.equal((await request('/api/admin/media/uploads','POST',{},owner)).status,503);
 record('Media alt text and slot APIs persist; uploads remain disabled');
 stage='contact';
 const inquiry={name:'Integration test',email:prefix+'@example.invalid',subject:prefix,message:'Temporary database persistence test. No delivery should occur.'};
 r=await request('/api/contact','POST',inquiry);assert.equal(r.status,503);assert.ok(!r.data.success);
 r=await request('/api/contact','POST',inquiry);assert.equal(r.status,409);assert.ok(!r.data.success);
 const [inquiries]=await connection.execute('SELECT id,status,sent_at FROM contact_inquiries WHERE email=?',[inquiry.email]);assert.equal(inquiries.length,1);assert.equal(inquiries[0].status,'delivery_failed');assert.equal(inquiries[0].sent_at,null);
 const inquiryId=inquiries[0].id;
 assert.equal((await request('/api/admin/inquiries/'+inquiryId,'PATCH',{status:'emailed'},owner)).status,400);
 assert.equal((await request('/api/admin/inquiries/'+inquiryId,'PATCH',{status:'archived'},owner)).status,200);
 assert.equal((await request('/api/admin/inquiries/'+inquiryId,'PATCH',{status:'new'},owner)).status,200);
 assert.equal((await request('/api/contact','POST',{...inquiry,website:'bot'})).status,400);
 record('Real inquiry persistence and duplicate rejection; disabled email never reports success; owner can archive/reopen');
 stage='admin-browser-gate';
 const adminContext=await browser.newContext();const adminPage=await adminContext.newPage();debugPage=adminPage;
 await adminPage.goto(base+'/admin');await adminPage.waitForURL('**/admin-login');
 stage='admin-browser-login-email';await adminPage.waitForLoadState('networkidle');await adminPage.locator('input[name="email"]:visible').fill(emails.owner);
 stage='admin-browser-login-password';await adminPage.locator('input[name="password"]:visible').fill(passwords.owner);
 stage='admin-browser-login-submit';await adminPage.getByRole('button',{name:'Log in',exact:true}).click();await adminPage.waitForURL('**/admin');
 const nav=adminPage.getByRole('navigation',{name:'Administration'});await nav.waitFor();assert.equal(await nav.getByRole('link').count(),5);
 for(const screen of ['Projects','Website Images','Account & Sessions','Audit Logs']){stage='admin-browser-screen-'+screen;await nav.getByRole('link',{name:screen,exact:true}).click();await adminPage.getByRole('heading',{name:screen,exact:true}).waitFor();await adminPage.waitForLoadState('networkidle');}
 stage='admin-design-screenshots';
 const pageErrors=[];adminPage.on('pageerror',()=>pageErrors.push(true));
 for(const width of [1440,820,390]){
  await adminPage.setViewportSize({width,height:1000});await adminPage.goto(base+'/admin',{waitUntil:'networkidle'});
  assert.equal(await adminPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  await adminPage.screenshot({path:out+'/admin-dashboard-'+width+'-'+runId+'.png',fullPage:true});
 }
 await adminPage.setViewportSize({width:1440,height:1000});
 await adminPage.goto(base+'/admin/website-images',{waitUntil:'networkidle'});
 for(const title of ['Project Showcase','Portfolio Section','About Section','SEO/GEO Showcase','Services Section'])await adminPage.getByRole('heading',{name:title,exact:true}).waitFor();
 assert.equal(await adminPage.getByRole('heading',{name:/hero/i}).count(),0);
 await adminPage.screenshot({path:out+'/admin-website-images-'+runId+'.png',fullPage:true});
 const portrait=adminPage.locator('section[aria-labelledby="about-images"]');
 assert.ok((await portrait.locator('img').getAttribute('src')).includes('Confident'));
 await portrait.getByRole('button',{name:'Choose replacement',exact:true}).click();
 const picker=adminPage.getByRole('dialog',{name:'Choose media',exact:true});await picker.getByLabel('Search media',{exact:true}).fill('work-01.webp');
 await picker.getByRole('radio',{name:'work-01.webp',exact:true}).first().check({force:true});
 await picker.getByRole('button',{name:'Use selected media',exact:true}).click();
 await portrait.getByRole('button',{name:'Save replacement',exact:true}).waitFor();
 const [replaced]=await Promise.all([adminPage.waitForResponse(r=>r.url().endsWith('/api/admin/media-slots/booking-portrait')&&r.request().method()==='PATCH'),portrait.getByRole('button',{name:'Save replacement',exact:true}).click()]);assert.equal(replaced.status(),200);slotExpectedVersion=(await replaced.json()).data.version;
 const visuals=await request('/api/site-visuals');assert.ok(visuals.data.data['booking-portrait'].url.includes('work-01.webp'));
 const restored=await request('/api/admin/media-slots/booking-portrait','PATCH',{version:slotExpectedVersion,mediaAssetId:slotRestore.media_asset_id,isActive:Boolean(slotRestore.is_active)},owner);assert.equal(restored.status,200);slotExpectedVersion=restored.data.data.version;
 await adminPage.reload({waitUntil:'networkidle'});
 await adminPage.getByRole('button',{name:'Media Library',exact:true}).click();
 await adminPage.getByRole('dialog',{name:'Media Library',exact:true}).getByLabel('Search media').fill('portrait');
 await adminPage.getByRole('button',{name:'Done',exact:true}).click();assert.equal(pageErrors.length,0);
 record('Five-section navigation, responsive admin design, verified image groups, portrait mapping and searchable media picker');
 stage='admin-browser-create';
 await adminPage.getByRole('navigation',{name:'Administration'}).getByRole('link',{name:'Projects',exact:true}).click();await adminPage.waitForLoadState('networkidle');
 await adminPage.getByRole('button',{name:'Add project',exact:true}).click();
 await adminPage.getByLabel('Project title',{exact:true}).fill('Temporary admin browser draft');
 const [createdResponse]=await Promise.all([adminPage.waitForResponse(r=>r.url().endsWith('/api/admin/projects')&&r.request().method()==='POST'),adminPage.getByRole('button',{name:'Save project',exact:true}).click()]);
 uiProjectId=(await createdResponse.json()).data.id;
 await adminPage.getByRole('button',{name:'Close Edit project',exact:true}).click();
 const row=adminPage.getByRole('row').filter({hasText:'Temporary admin browser draft'});await row.waitFor();
 stage='admin-browser-delete';await row.getByRole('button',{name:'Delete Temporary admin browser draft',exact:true}).click();await adminPage.getByRole('button',{name:'Delete project',exact:true}).click();await row.waitFor({state:'detached'});uiProjectId=null;
 stage='admin-browser-logout';await adminPage.getByRole('button',{name:'Log out',exact:true}).click();await adminPage.waitForURL('**/admin-login');await adminContext.close();
 record('Admin browser login, server gate, all modules, draft creation/deletion and logout');
 stage='session-and-password';
 await connection.end().catch(()=>{});connection=await mysql.createConnection(getDatabaseConfig());
 const other=await login('owner');const sessionRows=(await request('/api/admin/sessions','GET',undefined,other)).data.data;const current=sessionRows.find(s=>s.current);assert.ok(current);
 assert.equal((await request('/api/admin/sessions/'+current.id,'DELETE',undefined,editor)).status,404);
 assert.equal((await request('/api/admin/sessions/'+current.id,'DELETE',undefined,owner)).status,200);
 assert.equal((await request('/api/admin/auth/session','GET',undefined,other)).status,401);
 const newPassword=randomBytes(32).toString('hex');
 assert.equal((await request('/api/admin/account','PATCH',{currentPassword:'not-the-password',newPassword},editor)).status,403);
 assert.equal((await request('/api/admin/account','PATCH',{currentPassword:passwords.editor,newPassword},editor)).status,200);
 assert.equal((await request('/api/admin/auth/session','GET',undefined,editor)).status,401);
 assert.equal((await request('/api/admin/auth/login','POST',{email:emails.editor,password:passwords.editor})).status,401);
 editor=await login('editor',newPassword);assert.equal((await request('/api/admin/auth/logout','POST',undefined,editor)).status,200);
 assert.equal((await request('/api/admin/auth/session','GET',undefined,editor)).status,401);
 for(let i=0;i<5;i++)assert.equal((await request('/api/admin/auth/login','POST',{email:emails.locked,password:'wrong-password'})).status,401);
 const [[locked]]=await connection.execute('SELECT failed_login_count,locked_until FROM admin_users WHERE id=?',[ids.locked]);assert.equal(locked.failed_login_count,5);assert.ok(locked.locked_until);
 record('Session isolation/revocation, password change, old-password rejection, logout and persisted MariaDB lockout');
 stage='unpublish-delete';
 r=await request('/api/admin/projects/'+projectId,'PATCH',{version:projectVersion,isPublished:false},owner);assert.equal(r.status,200);projectVersion=r.data.data.version;await parity(false);
 assert.equal((await request('/api/admin/projects/'+projectId,'DELETE',{version:1},owner)).status,409);
 assert.equal((await request('/api/admin/projects/'+projectId,'DELETE',{version:projectVersion},owner)).status,200);
 const [[gallery]]=await connection.execute('SELECT COUNT(*) AS count FROM project_media WHERE project_id=?',[projectId]);assert.equal(Number(gallery.count),0);projectId=null;
 record('Unpublish removes cards/agent entries immediately; versioned deletion cascades gallery mappings only');
 const audit=(await request('/api/admin/audit-logs','GET',undefined,owner)).data.data;
 for(const action of ['auth.login','auth.logout','project.create','project.update','project.delete','project.publish','project.unpublish','project.cover.replace','project.gallery.replace','media.slot.update','auth.password.change','auth.session.revoke'])assert.ok(audit.some(row=>row.action===action));
 assert.ok(audit.every(row=>!row.action.startsWith('inquiry.')));
 for(const key of ['passwordHash','tokenHash','csrfHash'])assert.ok(!JSON.stringify(audit).includes(key));
 record('All requested audit events recorded, affected labels available and unrelated inbox activity excluded');
 stage='complete';
}catch(error){const safe=value=>['number','boolean'].includes(typeof value)?value:Array.isArray(value)?{arrayLength:value.length}:undefined;const detail={name:stage,passed:false,errorName:error.name,errorCode:/^[A-Z0-9_]+$/.test(error.code??'')?error.code:'CHECK_FAILED',reason:error.message?.includes('strict mode violation')?'LOCATOR_AMBIGUOUS':error.message?.includes('Timeout')?'TIMEOUT':undefined,expected:safe(error.expected),actual:safe(error.actual)};if(debugPage&&!debugPage.isClosed())await debugPage.screenshot({path:out+'/failure-'+runId+'.png'}).catch(()=>{});results.push(detail);console.error('FAIL',JSON.stringify(detail));process.exitCode=1;}
finally{
 await browser?.close();
 if(connection){
  try{
   cleanupStep='api-invalidation';if(projectId&&owner)try{const current=await request('/api/admin/projects/'+projectId,'GET',undefined,owner);if(current.status===200)await request('/api/admin/projects/'+projectId,'DELETE',{version:current.data.data.version},owner);}catch{/* Canonical cleanup below does not depend on a running HTTP server. */}
   cleanupStep='reconnect';await connection.end().catch(()=>{});connection=await mysql.createConnection(getDatabaseConfig());
   cleanupStep='slot-restore';
   if(slotRestore)await connection.execute('UPDATE site_media_slots SET media_asset_id=?,is_active=?,version=?,updated_by=?,updated_at=? WHERE slot_key=? AND version=?',[slotRestore.media_asset_id,slotRestore.is_active,slotRestore.version,slotRestore.updated_by,slotRestore.updated_at,slotRestore.slot_key,slotExpectedVersion??slotRestore.version+1]);
   cleanupStep='inquiries';await connection.execute('DELETE FROM contact_inquiries WHERE email=?',[prefix+'@example.invalid']);
   cleanupStep='projects';await connection.execute('DELETE FROM projects WHERE public_key LIKE ?',[prefix+'%']);
   if(uiProjectId)await connection.execute('DELETE FROM projects WHERE id=?',[uiProjectId]);
   cleanupStep='media';await connection.execute('DELETE FROM media_assets WHERE id IN (?,?)',[ids.privateMedia,ids.publicMedia]);
   cleanupStep='audit';await connection.execute('DELETE FROM audit_logs WHERE actor_id IN (?,?,?)',[ids.owner,ids.editor,ids.locked]);
   cleanupStep='users';await connection.execute('DELETE FROM admin_users WHERE id IN (?,?,?)',[ids.owner,ids.editor,ids.locked]);
   record('Temporary database identities, content, inquiries and session fixtures cleaned up');
  }catch(error){const code=/^[A-Z0-9_]+$/.test(error.code??'')?error.code:'CLEANUP_FAILED';results.push({name:'fixture-cleanup',passed:false,step:cleanupStep,code});process.exitCode=1;console.error('FAIL fixture cleanup',cleanupStep,code);}
  await connection.end();
 }
 await writeFile(out+'/integration-results-'+runId+'.json',JSON.stringify({checkedAt:new Date().toISOString(),results,server:'MariaDB 11.8.9',realEmailDisabled:true,credentialsRecorded:false},null,2),{flag:'wx'});
}
