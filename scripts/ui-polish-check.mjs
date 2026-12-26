import {spawn} from 'node:child_process';
import fs from 'node:fs';
const phase=process.argv[2];
if(!/^[1-9]$/.test(phase??''))throw Error('Expected phase 1–9');
fs.mkdirSync('reports/ui-polish-v2/checks',{recursive:true});
const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>
  ['PATH','SYSTEMROOT','WINDIR','TEMP','TMP','HOME','USERPROFILE','COMSPEC','CI'].includes(key.toUpperCase())));
Object.assign(env,{NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:5495',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'validation-placeholder',
  SUPABASE_SECRET_KEY:'validation-placeholder',NEXT_PUBLIC_APP_URL:'http://127.0.0.1:3295',NEXT_TELEMETRY_DISABLED:'1',
  GARCILOGA_BUILD_CPUS:'2',CODEZERO_ENVIRONMENT:'sandbox',CODEZERO_WORKSPACE_SANDBOX:'1',CODEZERO_SANDBOX_PROJECT_REF:'local',CODEZERO_ROLE_TRAINING:'1'});
const names=['lint','typecheck','test','build'];
const start=process.argv[3]?names.indexOf(process.argv[3]):0;
if(start<0)throw Error('Unknown check');
const results=start?JSON.parse(fs.readFileSync(`reports/ui-polish-v2/checks/phase-${phase}.json`,'utf8')).filter(r=>names.indexOf(r.name)<start):[];
for(const name of names.slice(start)){
  const log=fs.openSync(`reports/ui-polish-v2/checks/phase-${phase}-${name}.log`,'w');
  const code=await new Promise((resolve,reject)=>{
    // Same complete suite as npm test, with bounded workers on Windows.
    const testFiles=fs.readdirSync('tests').filter(f=>f.endsWith('.test.mjs')).map(f=>`tests/${f}`);
    const job=name==='test'
      ?spawn(process.execPath,['--test','--test-concurrency=2',...testFiles],{env,stdio:['ignore',log,log]})
      :spawn('npm.cmd',['run',name],{env,shell:true,stdio:['ignore',log,log]});
    job.once('error',reject);job.once('exit',resolve);
  });
  fs.closeSync(log);results.push({name,code});console.log(JSON.stringify({phase,name,code}));
  if(code!==0){process.exitCode=1;break;}
}
fs.writeFileSync(`reports/ui-polish-v2/checks/phase-${phase}.json`,JSON.stringify(results,null,2));
