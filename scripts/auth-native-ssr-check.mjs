import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';

// Run after `npm run build -- --webpack`. Public QA key only; no account login,
// mail, administrative credential or database writes are used in this smoke test.
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3267'],{env:{...process.env,NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_ueV-MilksWdQNvoU7SY4aQ_ncIEKyYT',SUPABASE_SECRET_KEY:'mvp0-disabled-no-admin-key',NEXT_PUBLIC_APP_URL:'http://127.0.0.1:3267'},stdio:['ignore','pipe','pipe']});
try {
  await new Promise((resolve,reject)=>{
    let out='';
    const timer=setTimeout(()=>reject(Error('START_TIMEOUT')),20000);
    child.stdout.on('data',chunk=>{out+=chunk;if(out.includes('Ready')){clearTimeout(timer);resolve();}});
    child.on('error',error=>{clearTimeout(timer);reject(error);});
    child.on('exit',code=>{clearTimeout(timer);reject(Error('START_EXIT_'+code));});
  });
  for(const path of ['/login','/login?modo=registro','/recover-access']) {
    const response=await fetch('http://127.0.0.1:3267'+path);
    const html=await response.text();
    assert.equal(response.status,200);
    const forms=html.match(/<form\b[^>]*>/g)||[];
    assert.equal(forms.length,1);
    assert.match(forms[0],/method="post"/);
    assert.ok(forms[0].includes('action="'+path.split('?')[0]+'"'));
    console.log('PASS HTTP SSR native POST '+path);
  }
  const response=await fetch('http://127.0.0.1:3267/reset-password?error=access_denied');
  const html=await response.text();
  assert.equal(response.status,200);
  assert.ok(!/<form\b/.test(html));
  console.log('PASS HTTP SSR invalid recovery has no password form');
} finally { child.kill('SIGTERM'); }
