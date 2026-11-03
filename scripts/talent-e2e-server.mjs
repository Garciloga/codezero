// Local-only E2E target for talent-02: synthetic Supabase (anonymous) + Next dev with the in-memory
// talent fixture. Allowlisted env; never reads live credentials. The fixture is refused in production builds.
import http from 'node:http';
import {spawn} from 'node:child_process';
import {createSupabaseFixture} from './release-supabase-fixture.mjs';

const fixture=createSupabaseFixture({});
const db=http.createServer(fixture.handle);
await new Promise((resolve,reject)=>{db.once('error',reject);db.listen(5497,'127.0.0.1',resolve);});
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>['PATH','HOME','TEMP','TMP','CI'].includes(k.toUpperCase())));
Object.assign(env,{
 NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:5497',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'validation-placeholder',
 SUPABASE_SECRET_KEY:'validation-placeholder',NEXT_PUBLIC_APP_URL:'http://127.0.0.1:3297',NEXT_TELEMETRY_DISABLED:'1',
 CODEZERO_ENVIRONMENT:'sandbox',TALENT_E2E_FIXTURE:'1',NODE_ENV:'development',
});
// Generated localisation sections are build inputs (gitignored), same as the release fixture.
await new Promise((resolve,reject)=>{const job=spawn(process.execPath,['scripts/localization-sections.mjs'],{env,stdio:'inherit'});job.once('error',reject);job.once('exit',c=>c===0?resolve():reject(Error('localization sections failed')));});
const app=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','-H','127.0.0.1','-p','3297'],{env,stdio:'inherit'});
const stop=()=>{app.kill('SIGTERM');db.close();};
process.on('SIGTERM',stop);process.on('SIGINT',stop);
app.once('exit',code=>{db.close();process.exit(code??0);});
