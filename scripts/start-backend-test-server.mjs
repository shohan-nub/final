// Local integration test server: no real email can be sent, even if .env.local configures it.
import { loadEnvFile } from 'node:process';
try { loadEnvFile('.env.local'); } catch(e) { if(e.code!=='ENOENT') throw Error('Environment load failed.'); }
process.env.SMTP_PASS='';
process.env.RESEND_API_KEY='';
process.argv=[process.argv[0],new URL('../node_modules/next/dist/bin/next',import.meta.url).pathname,'start','-p',process.env.TEST_PORT||'3250'];
await import('../node_modules/next/dist/bin/next');
