import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { rootCertificates } from 'node:tls';
import { registerHooks } from 'node:module';
import { extname, join } from 'node:path';
import test from 'node:test';
import ts from 'typescript';
import { EventEmitter } from 'node:events';
import { MySqlDialect } from 'drizzle-orm/mysql-core';
import { hiddenInput } from '../scripts/hidden-input.mjs';

const nativeNext = new URL('../node_modules/next/server.js', import.meta.url).href;
globalThis.__dbRows = [];
const query = { from(){return this}, innerJoin(){return this}, where(){return this}, orderBy(){return this}, limit(){return this}, then(resolve){return Promise.resolve(globalThis.__dbRows).then(resolve)} };
globalThis.__db = { select(){return Object.create(query)} };
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'server-only') return { url: 'data:text/javascript,', shortCircuit: true };
    if (specifier === 'next/cache') return { url: 'data:text/javascript,export const cacheLife=()=>{};export const cacheTag=()=>{};export const revalidateTag=()=>{};export const revalidatePath=()=>{};', shortCircuit: true };
    if (specifier === '@/db') return { url: 'data:text/javascript,export const getDatabase=()=>globalThis.__db;', shortCircuit: true };
    if (specifier === 'next/server') return { url: nativeNext, shortCircuit: true };
    if (specifier.startsWith('@/')) return next(new URL('../src/' + specifier.slice(2) + '.ts', import.meta.url).href, context);
    if (specifier.startsWith('.') && !extname(specifier) && context.parentURL?.endsWith('.ts')) return next(specifier + '.ts', context);
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url.endsWith('.json') && !url.includes('/node_modules/')) return { format: 'module', source: 'export default ' + readFileSync(new URL(url), 'utf8'), shortCircuit: true };
    if (!url.endsWith('.ts')) return next(url, context);
    return { format: 'module', source: ts.transpileModule(readFileSync(new URL(url), 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText, shortCircuit: true };
  },
});
globalThis.fetch = async () => { throw Error('Unexpected network access'); };
const { hashPassword, verifyPassword } = await import('../src/db/passwords.ts');
const { getDatabaseConfig } = await import('../src/db/config.ts');
const { adminUsers } = await import('../src/db/schema.ts');
const admin = await import('../src/lib/backend/admin.ts');
const management = await import('../src/lib/backend/management.ts');
const { listPublicProjects } = await import('../src/lib/backend/catalog.ts');

test('interactive provisioning never echoes password keystrokes and requires a terminal', async () => {
  const input = new EventEmitter();Object.assign(input,{isTTY:true,isRaw:false,setRawMode(value){this.isRaw=value},pause(){},resume(){}});
  let output='';const pending=hiddenInput('Password: ',input,{write(value){output+=value}});
  input.emit('data',Buffer.from('test-secret-password\r'));
  assert.equal(await pending,'test-secret-password');assert.equal(output,'Password: \n');assert.equal(input.isRaw,false);
  assert.throws(()=>hiddenInput('Password: ',{isTTY:false},{write(){}}),e=>e.code==='INTERACTIVE_TERMINAL_REQUIRED');
});

test('passwords are independently salted, verified and reject malformed/incorrect values', async () => {
  const [first, second] = await Promise.all([hashPassword('test-only-unique-password'), hashPassword('test-only-unique-password')]);
  assert.notEqual(first, second);
  assert.equal(await verifyPassword('test-only-unique-password', first), true);
  assert.equal(await verifyPassword('wrong-password', first), false);
  assert.equal(await verifyPassword('anything', 'scrypt$1$1$1$x$x'), false);
});
test('only literal IPv4 loopback skips the mysql2 SSL request and CA loading', () => {
  const previous = process.env;
  const dir = mkdtempSync(join(tmpdir(), 'mysql-ca-'));
  try {
    process.env = { ...previous, DB_HOST: '127.0.0.1', DB_PORT: '3306', DB_USER: 'test',
      DB_PASSWORD: 'test', DB_NAME: 'test', DB_SSL_CA_FILE: join(dir, 'ca.pem') };
    assert.equal(Object.hasOwn(getDatabaseConfig(), 'ssl'), false);

    const strict = { rejectUnauthorized: true, verifyIdentity: true, minVersion: 'TLSv1.2' };
    delete process.env.DB_SSL_CA_FILE;
    for (const host of ['srv1749.hstgr.io', 'localhost', '::1', '127.0.0.2', '127.0.0.1.example', ' 127.0.0.1 ']) {
      process.env.DB_HOST = host;
      assert.deepEqual(getDatabaseConfig().ssl, strict);
    }
    process.env.DB_HOST = 'srv1749.hstgr.io';
    process.env.DB_SSL_CA_FILE = join(dir, 'ca.pem');
    assert.throws(getDatabaseConfig, { code: 'ENOENT' });
    writeFileSync(process.env.DB_SSL_CA_FILE, rootCertificates[0]);
    const config = getDatabaseConfig();
    assert.deepEqual(config.ssl, { ...strict, ca: rootCertificates[0] });
    assert.equal(config.multipleStatements, false);
    process.env.DB_PORT = 'bad';
    assert.throws(getDatabaseConfig, /DB_PORT/);
  } finally {
    process.env = previous;
    rmSync(dir, { recursive: true, force: true });
  }
});
test('admin body limits, same-origin and content type checks reject unsafe requests', async () => {
  admin.requireOrigin(new Request('http://localhost:3250/api/admin/auth/login',{headers:{host:'127.0.0.1:3250',origin:'http://127.0.0.1:3250'}}));
  assert.throws(()=>admin.requireOrigin(new Request('http://localhost:3250/api/admin/auth/login',{headers:{host:'127.0.0.1:3250',origin:'https://untrusted.invalid','x-forwarded-host':'untrusted.invalid'}})),e=>e.status===403);
  const request = (origin, body='{}', headers={}) => new Request('https://example.test/api/admin/projects', { method:'POST', headers:{'content-type':'application/json',origin,...headers},body });
  await assert.rejects(admin.readAdminJson(request('https://other.test')), e=>e.status===403);
  await assert.rejects(admin.readAdminJson(request('https://example.test','{}',{'content-type':'text/plain'})), e=>e.status===415);
  await assert.rejects(admin.readAdminJson(request('https://example.test','x'.repeat(33000))), e=>e.status===413);
  await assert.rejects(admin.readAdminJson(request('https://example.test','{')), e=>e.status===400);
});
test('sessions require active unexpired database identity, same origin and hashed CSRF', async () => {
  await assert.rejects(admin.requireAdmin(new Request('https://example.test/api/admin/projects')), e=>e.status===401);
  const cookie='portfolio_admin_session='+'a'.repeat(64);
  const request = csrf => new Request('https://example.test/api/admin/projects', { headers:{cookie, origin:'https://example.test', ...(csrf?{'x-csrf-token':csrf}:{})} });
  globalThis.__dbRows=[];
  await assert.rejects(admin.requireAdmin(request()), e=>e.status===401);
  const csrf='b'.repeat(64);
  globalThis.__dbRows=[{user:{id:'user',email:'test@example.invalid',role:'editor'},session:{id:'session',csrfHash:admin.tokenHash(csrf)}}];
  await assert.rejects(admin.requireAdmin(request(),true), e=>e.status===403);
  assert.equal((await admin.requireAdmin(request(csrf),true)).id,'user');
  assert.throws(()=>management.ownerOnly('editor'),e=>e.status===403);
  management.ownerOnly('owner');
});
test('project URLs remain optional, category/theme inputs and unsafe URLs are rejected', () => {
  const project={publicKey:'work-new',slug:'work-new',title:'Example',coverAlt:'Example image'};
  const parsed=management.parse(management.projectInput,project);
  assert.equal(parsed.liveUrl,null);assert.equal(parsed.githubUrl,null);assert.equal(parsed.isPublished,false);
  for (const extra of [{categoryId:'invented'},{theme:'modern'},{liveUrl:'javascript:alert(1)'},{liveUrl:'https://user:pass@example.test'}]) assert.throws(()=>management.parse(management.projectInput,{...project,...extra}),e=>e.status===400);
  assert.deepEqual(management.parseProjectUpdate({version:1,isPublished:true}),{version:1,patch:{isPublished:true}});
  assert.deepEqual(management.parseProjectUpdate({version:2,liveUrl:null}),{version:2,patch:{liveUrl:null}});
});
test('public DTOs exclude internal media metadata and untrusted URLs', async () => {
  const project={id:'private-db-id',publicKey:'work-test',slug:'work-test',title:'Example',description:null,displayLabel:'Label',coverAlt:'An image',liveUrl:null,githubUrl:null,sortOrder:0,publishedAt:'2026-12-04 00:00:00.000'};
  globalThis.__dbRows=[{project,media:{publicPath:'/creative-portfolio-gallery/work-01.webp',storageKey:'private-storage-key',sha256:'private-hash'}},{project,media:{publicPath:'https://untrusted.test/private.png'}}];
  const rows=await listPublicProjects();assert.equal(rows.length,1);assert.equal(rows[0].category,null);assert.equal(rows[0].liveUrl,null);
  assert.ok(!JSON.stringify(rows).includes('private-'));assert.ok(!JSON.stringify(rows).includes('sha256'));
});
test('failed login lockouts preserve the active lock and serialize concurrent failures', async () => {
  const originalDatabase=globalThis.__db;
  const user={id:'lockout-test-user',email:'owner@example.invalid',passwordHash:await hashPassword('test-only-correct-password'),role:'owner',isActive:true,failedLoginCount:0,lockedUntil:null,lastLoginAt:null,updatedAt:null};
  let rowLockTail=Promise.resolve(), insertedRows=0;
  const dbTime=value=>new Date(value).toISOString().slice(0,23).replace('T',' ');
  const applyUserUpdate=values=>{
    let lockedUntil=values.lockedUntil;
    if(lockedUntil&&typeof lockedUntil==='object'){
      const statement=new MySqlDialect().sqlToQuery(lockedUntil).sql;
      assert.match(statement,/DATE_ADD\(UTC_TIMESTAMP\(3\), INTERVAL 15 MINUTE\)/i);
      lockedUntil=dbTime(Date.now()+15*60*1000);
    }
    Object.assign(user,values,{lockedUntil});
  };
  const selectBuilder=()=>({
    from(){return this},
    where(){return this},
    limit(){return Promise.resolve([{...user}])},
    for(){return Promise.resolve([{failedLoginCount:user.failedLoginCount,lockedUntil:user.lockedUntil}])},
  });
  globalThis.__db={
    select(){return selectBuilder()},
    transaction:async callback=>{
      let releaseRowLock;
      const tx={
        select(){return{
          from(){return this},
          where(){return this},
          for:async()=>{
            const previous=rowLockTail;
            rowLockTail=new Promise(resolve=>{releaseRowLock=resolve});
            await previous;
            return [{failedLoginCount:user.failedLoginCount,lockedUntil:user.lockedUntil}];
          },
        }},
        update(table){assert.equal(table,adminUsers);return{set(values){return{where:async()=>applyUserUpdate(values)}}}},
        insert(){return{values:async()=>{insertedRows++}}},
      };
      try{return await callback(tx)}finally{releaseRowLock?.()}
    },
  };
  let attemptNumber=0;
  const attempt=password=>admin.login(`lockout-attempt-${attemptNumber++}@example.invalid`,password);
  const denied=()=>assert.rejects(attempt('incorrect-test-password'),error=>error.status===401&&error.message==='Invalid login.');
  const assertActiveLock=lockedUntil=>{
    const remaining=Date.parse(`${lockedUntil.replace(' ','T')}Z`)-Date.now();
    assert.ok(remaining>14*60*1000&&remaining<=15*60*1000);
  };
  try{
    for(let i=0;i<4;i++)await denied();
    assert.equal(user.failedLoginCount,4);
    assert.equal(user.lockedUntil,null);
    await denied();
    assert.equal(user.failedLoginCount,5);
    const originalLock=user.lockedUntil;
    assertActiveLock(originalLock);
    await denied();
    await denied();
    assert.equal(user.failedLoginCount,5);
    assert.equal(user.lockedUntil,originalLock);

    user.failedLoginCount=4;
    user.lockedUntil=null;
    const concurrent=await Promise.all([attempt('incorrect-test-password').catch(error=>error),attempt('incorrect-test-password').catch(error=>error)]);
    for(const result of concurrent)assert.equal(result.message,'Invalid login.');
    assert.equal(user.failedLoginCount,5);
    assertActiveLock(user.lockedUntil);

    user.failedLoginCount=4;
    user.lockedUntil=dbTime(Date.now()-1000);
    await denied();
    assert.equal(user.failedLoginCount,5);
    assertActiveLock(user.lockedUntil);

    user.failedLoginCount=5;
    user.lockedUntil=dbTime(Date.now()-1000);
    const result=await attempt('test-only-correct-password');
    assert.equal(result.user.id,user.id);
    assert.equal(user.failedLoginCount,0);
    assert.equal(user.lockedUntil,null);
    assert.ok(user.lastLoginAt);
    assert.equal(insertedRows,2);
  }finally{
    globalThis.__db=originalDatabase;
  }
});

test('login 503 logs only allowlisted classifications and preserves its public response', async t => {
  const { POST } = await import('../src/app/api/admin/auth/login/route.ts');
  const previous = globalThis.__db;
  const logs = t.mock.method(console, 'error', () => {});
  const request = () => new Request('https://example.test/api/admin/auth/login', {
    method: 'POST',
    headers: { origin: 'https://example.test', 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'diagnostic@example.invalid', password: 'sensitive-test-value' }),
  });
  const driver = Object.assign(new Error('sensitive driver message'), { code: 'ECONNREFUSED' });
  globalThis.__db = { select() { throw new Error('sensitive query and parameters', { cause: driver }); } };
  try {
    const response = await POST(request());
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { success:false, error:{ code:'BACKEND_UNAVAILABLE', message:'The backend is temporarily unavailable.' } });
    assert.deepEqual(logs.mock.calls[0].arguments, [{stage:'login.user_lookup',errorName:'Error',code:'ECONNREFUSED'}]);
    driver.name = 'sensitive error name';
    driver.code = 'sensitive driver code';
    driver.cause = driver;
    await POST(request());
    assert.deepEqual(logs.mock.calls[1].arguments, [{stage:'login.user_lookup',errorName:'Error',code:'UNCLASSIFIED'}]);
    const rejected = await POST(new Request('https://example.test/api/admin/auth/login', {method:'POST'}));
    assert.equal(rejected.status, 403);
    assert.equal(logs.mock.calls.length, 2);
  } finally { globalThis.__db = previous; }
});

test('storage probe uses the session endpoint token and enforces all write guards before filesystem access', async () => {
  const diagnostics = await import('../src/app/api/admin/storage/diagnostics/route.ts');
  const session = await import('../src/app/api/admin/auth/session/route.ts');
  const { existsSync, readdirSync, writeFileSync } = await import('node:fs');
  const directory = mkdtempSync(join(tmpdir(), 'owner-probe-test-'));
  const root = join(directory, 'storage');
  const previousEnv = process.env;
  const previousRows = globalThis.__dbRows;
  const origin = 'https://admin.example.test';
  const url = origin + '/api/admin/storage/diagnostics';
  const raw = 'a'.repeat(64);
  const cookie = admin.sessionCookie + '=' + raw;
  const owner = { user:{ id:'test-owner', role:'owner' }, session:{ id:'test-session', csrfHash:admin.tokenHash(admin.tokenHash('csrf:' + raw)) } };
  try {
    process.env = { ...previousEnv, NODE_ENV:'development', MEDIA_LOCAL_STORAGE_DIR:root };
    globalThis.__dbRows = [owner];
    assert.equal((await diagnostics.GET(new Request(url, {headers:{cookie}}))).status, 200);
    const auth = await session.GET(new Request(origin + '/api/admin/auth/session', {headers:{cookie}}));
    const { csrfToken } = (await auth.json()).data;
    const headers = {origin, cookie, 'content-type':'application/json', 'x-csrf-token':csrfToken};
    const post = (overrides={}, payload={operation:'probe'}) => diagnostics.POST(new Request(url, {
      method:'POST', headers:{...headers,...overrides}, body:JSON.stringify(payload),
    }));
    for (const [override, status, message] of [
      [{cookie:''},401,'Authentication required.'],
      [{origin:'https://elsewhere.example'},403,'Same-origin request required.'],
      [{'x-csrf-token':''},403,'Invalid CSRF token.'],
      [{'x-csrf-token':'b'.repeat(64)},403,'Invalid CSRF token.'],
    ]) {
      const response = await post(override);
      assert.equal(response.status,status);
      assert.equal((await response.json()).error.message,message);
    }
    globalThis.__dbRows = [{...owner,user:{...owner.user,role:'editor'}}];
    assert.equal((await post()).status,403);
    globalThis.__dbRows = [owner];
    for (const payload of [{}, {operation:'delete'}, {operation:'probe',path:directory}, ['probe']]) {
      assert.equal((await post({},payload)).status,400);
    }
    assert.equal(existsSync(root),false);
    const response = await post();
    assert.equal(response.status,200);
    const result = (await response.json()).data;
    assert.equal(result.writeReadDeleteVerified,true);
    assert.equal(result.productionUploadsEnabled,false);
    assert.ok(!readdirSync(join(root,'.verification')).some(name=>name.startsWith('check-')));
    // Damage only the disposable test fixture to exercise a real verifier failure.
    writeFileSync(join(root,'.verification','canary'),'invalid test canary');
    const failure = await post();
    assert.equal(failure.status,409);
    const failed = await failure.json();
    assert.equal(failed.data.productionUploadsEnabled,false);
    assert.equal(failed.data.writeReadDeleteVerified,false);
    assert.ok(!JSON.stringify(failed).includes(root));
  } finally {
    globalThis.__dbRows = previousRows;
    process.env = previousEnv;
    rmSync(directory,{recursive:true,force:true});
  }
});
