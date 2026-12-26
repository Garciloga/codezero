#!/usr/bin/env node
/**
 * P0 Garciloga Experience - compilación reproducible sin GitHub Actions.
 * No fusiona, despliega, firma comercialmente ni publica APK.
 * node scripts/garciloga-experience-p0-build.mjs
 * Requiere checkout completo de PR #282, Node y SDK Android configurado.
 */
import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {dirname,resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const destination=join(root,'reports','experience-p0');
const argv=new Set(process.argv.slice(2));
const webOnly=argv.has('--web-only'), androidOnly=argv.has('--android-only');
if(webOnly&&androidOnly){console.error('Elige solo --web-only o --android-only');process.exit(2);}
const report={schema:1,run_at:new Date().toISOString(),scope:'local-qa',git_branch:null,git_sha:null,
  phases:[],apk:null,summary:'BLOCKED'};
function command(name,program,args,cwd=root){
 const start=Date.now();
 const r=spawnSync(program,args,{cwd,stdio:'inherit',shell:process.platform==='win32'&&/\.(cmd|bat)$/i.test(program)});
 const status=r.error?'BLOCKED':r.status===0?'PASS':'FAIL';
 report.phases.push({name,status,exit_code:r.status,elapsed_ms:Date.now()-start,
   error:r.error?.message??null});
 return status==='PASS';
}
function finish(){
 mkdirSync(destination,{recursive:true});
 report.summary=report.phases.every(p=>p.status==='PASS')?'PASS':
   report.phases.some(p=>p.status==='FAIL')?'FAIL':'BLOCKED';
 writeFileSync(join(destination,'build-report.json'),JSON.stringify(report,null,2)+'\n');
 console.log('Informe:',join(destination,'build-report.json'),'Estado:',report.summary);
 process.exitCode=report.summary==='PASS'?0:report.summary==='FAIL'?1:2;
}
if(!existsSync(join(root,'package.json'))||!existsSync(join(root,'mobile/android/gradlew'))){
 report.phases.push({name:'source-checkout',status:'BLOCKED',error:'Faltan archivos: utiliza el checkout completo del PR #282'});
 finish();
}else{
 const npm=process.platform==='win32'?'npm.cmd':'npm';
 const gradle=process.platform==='win32'?'gradlew.bat':'./gradlew';
 const sha=spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'});
 const br=spawnSync('git',['branch','--show-current'],{cwd:root,encoding:'utf8'});
 report.git_sha=sha.status===0?sha.stdout.trim():null;
 report.git_branch=br.status===0?br.stdout.trim():null;
 let ready=true;
 if(!androidOnly){
   if(!existsSync(join(root,'node_modules'))){
     ready=command('npm ci',npm,['ci']);
   }
   if(ready)ready=command('leadership & privacy contracts',process.execPath,
     ['--experimental-strip-types','--test','tests/leadership-progress.test.mjs','tests/team-peer-progress-privacy.test.mjs']);
   if(ready)ready=command('TypeScript Next.js',npm,['run','typecheck']);
   if(ready)ready=command('Next.js build',npm,['run','build']);
 }
 if(!webOnly&&ready){
   const sdk=Boolean(process.env.ANDROID_HOME||process.env.ANDROID_SDK_ROOT
     ||existsSync(join(root,'mobile/android/local.properties')));
   if(!sdk) report.phases.push({name:'Android SDK',status:'BLOCKED',error:'Define ANDROID_HOME/ANDROID_SDK_ROOT o mobile/android/local.properties'});
   else {
     const cwd=join(root,'mobile','android');
     const gradleReady=command('Android JVM tests',gradle,['--no-daemon','testDebugUnitTest'],cwd);
     if(gradleReady&&command('Android APK debug',gradle,['--no-daemon','assembleDebug'],cwd)){
       const path=join(cwd,'app','build','outputs','apk','debug','app-debug.apk');
       if(existsSync(path)){
         const bytes=readFileSync(path);
         report.apk={path,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),
           distribution:'NO: debug QA, no firma comercial; NO sobrescribir versión oficial'};
       }else report.phases.push({name:'APK artifact',status:'FAIL',error:'Gradle terminó sin el APK esperado'});
     }
   }
 }
 finish();
}
