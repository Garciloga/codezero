// Targeted continuation: re-open the review page after another user submits v2.
import fs from 'node:fs';import assert from 'node:assert/strict';import {webkit} from 'playwright';
const credentials=JSON.parse(fs.readFileSync(process.env.PM2_QA_IDENTITIES,'utf8'));
const access=JSON.parse(fs.readFileSync(process.env.PM2_QA_ACCESS,'utf8'));
const base=new URL(access.baseUrl).origin,course=process.env.PM2_QA_COURSE,slug=process.env.PM2_QA_SLUG;
if(!/^[a-f0-9-]{36}$/.test(course)||!/^pm2-browser-[0-9]+$/.test(slug)||!base.endsWith('.vercel.app'))throw Error('Invalid QA target');
const out=process.env.PM2_QA_REPORT_DIR??'reports/qa-academy-remote/version';fs.mkdirSync(out,{recursive:true});
const b=await webkit.launch({proxy:{server:process.env.HTTPS_PROXY}}),results=[];
async function person(role){
 const c=await b.newContext(),p=await c.newPage(),u=credentials.people.find(x=>x.role===role);
 await c.request.get(base+'/login?_vercel_share='+encodeURIComponent(access.share));
 await p.goto(base+'/login');await p.waitForLoadState('networkidle');await p.locator('[name=email]').pressSequentially(u.email,{delay:15});await p.locator('[name=password]').fill(u.password);
 const response=p.waitForResponse(r=>r.url().endsWith('/api/auth/login'));await p.locator('form button[type=submit]').click();assert.equal((await response).status(),200);await p.waitForURL(/\/inicio/);return p;
}
async function click(p,name){await Promise.all([p.waitForNavigation({waitUntil:'domcontentloaded'}),p.getByRole('button',{name,exact:true}).click()]);}
try{
 const reviewer=await person('reviewer'),learner=await person('learner');results.push({name:'reviewer and learner use real Preview login',status:'PASS'});
 await reviewer.goto(base+'/internal/academic/courses/'+course);await reviewer.reload({waitUntil:'networkidle'});
 console.log('Review page state:',(await reviewer.locator('main > p').first().textContent()).slice(0,100));
 await click(reviewer,'Aprobar');assert.match(reviewer.url(),/done=approve/);await reviewer.reload({waitUntil:'networkidle'});
 await click(reviewer,'Publicar versión');assert.match(reviewer.url(),/done=publish/);results.push({name:'independent reviewer approves and publishes version 2',status:'PASS'});console.log('PASS version 2 approved and published through browser');
 await learner.goto(base+'/courses/'+slug+'?m=0&l=2');await learner.reload({waitUntil:'networkidle'});
 assert.match(await learner.locator('.published-course-header .pill').textContent(),/2/);assert.match(await learner.locator('.published-course-progress').textContent(),/0 de 3/);assert.equal(await learner.locator('.published-course-body').count(),0);
 results.push({name:'newly published version has zero inherited reads and locked content',status:'PASS'});console.log('PASS new version resets reads and stays locked');
 await learner.screenshot({path:out+'/version-2-locked.png',fullPage:true});
}catch(error){let message=String(error.message);for(const secret of [access.share,...credentials.people.map(p=>p.password)])if(secret)message=message.replaceAll(secret,'[redacted]').replaceAll(encodeURIComponent(secret),'[redacted]');results.push({name:'version continuation',status:'FAIL',message});throw new Error(message);}finally{await b.close();fs.writeFileSync(out+'/result.json',JSON.stringify({scope:'Vercel Preview + real Supabase QA Auth/PostgreSQL',results},null,2)+'\n');}
