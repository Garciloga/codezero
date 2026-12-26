import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('company Pocket assignment is mandatory for employees, but not company/platform administrators',()=>{
 const policy=read('lib/pocket/employee-experience.ts');
 assert.match(policy,/experience!=='pocket'/);
 assert.match(policy,/companyRole==='owner'\|\|companyRole==='admin'/);
 assert.match(policy,/platformRole==='owner'\|\|platformRole==='admin'/);
 assert.match(policy,/if\(paused/);
});

test('classic home URLs cannot bypass employee assignment with URL query parameters',()=>{
 const inicio=read('app/inicio/page.tsx');
 const dashboard=read('app/dashboard/page.tsx');
 assert.match(inicio,/employeePocketRequired\(/);
 assert.match(inicio,/redirect\('\/mobile'\)/);
 assert.match(dashboard,/employeePocketRequired\(/);
 assert.match(dashboard,/redirect\('\/mobile'\)/);
 assert.ok(inicio.indexOf('employeePocketRequired(')<inicio.indexOf('const view = resolveHomeView('));
 assert.ok(dashboard.indexOf('employeePocketRequired(')<dashboard.indexOf('if(view!=="learning")'));
});

test('Pocket employees receive Pocket-only shell with no workspace switcher or classic navigation',()=>{
 const layout=read('app/layout.tsx');
 const shell=read('app/components/vivo-shell.tsx');
 const pocket=read('app/components/pocket-employee-shell.tsx');
 assert.match(layout,/pocketEmployeeOnly=\{pocketEmployeeOnly\}/);
 assert.match(shell,/if\(pocketEmployeeOnly\)return <PocketEmployeeShell/);
 assert.match(pocket,/href="\/mobile"/);
 assert.match(pocket,/href="\/mobile\/jornada"/);
 assert.match(pocket,/href="\/mobile\/modulos"/);
 assert.match(pocket,/mobileCenterEnabled workspace="personal"/);
 assert.ok(shell.indexOf('if(pocketEmployeeOnly)')<shell.indexOf('const org ='));
});

test('company owner/admin is the only role permitted to set the shared choice',()=>{
 const api=read('app/api/company/mobile-experience/route.ts');
 assert.match(api,/!ctx.manager\|\|ctx.profile.status!=='active'/);
 const profile=read('app/profile/page.tsx');
 assert.match(profile,/\["owner","admin"\].includes\(org.role\)/);
 const setting=read('app/components/enterprise/company-mobile-mode-setting.tsx');
 assert.match(setting,/Pocket obligatorio para empleados/);
});

test('effective mobile appearance respects administrator exemption without changing employee Pocket assignment',()=>{
 const layout=read('app/layout.tsx');
 const declaration=layout.match(/const mobileManagementExempt=([\s\S]*?);\s*const pocketEnabled=([^;]+);/);
 assert.ok(declaration,'layout must declare an effective Pocket flag separate from company preference');
 // Execute the exact production expressions with synthetic roles only.
 const evaluate=Function('navigation','mobileExperience','mobileToolboxPaused',
  'const mobileManagementExempt='+declaration[1]+'; return '+declaration[2]+';');
 for(const row of [
  ['owner','member','pocket',false,false],
  ['admin','member','pocket',false,false],
  ['member','owner','pocket',false,false],
  ['member','admin','pocket',false,false],
  [null,'owner','pocket',false,false],
  ['member','member','pocket',false,true],
  ['supervisor','member','pocket',false,true],
  ['manager','member','classic',false,false],
  ['member','member','pocket',true,false],
  [null,'member','pocket',false,true],
 ]){
  const [companyRole,platformRole,experience,paused,expected]=row;
  const navigation={organization:companyRole?{role:companyRole}:null,profile:{role:platformRole}};
  assert.equal(evaluate(navigation,experience,()=>paused),expected,JSON.stringify(row));
 }
 assert.match(layout,/data-mobile-experience=\{pocketEnabled\?"pocket":"classic"\}/);
 assert.match(layout,/mobileCenterEnabled=\{pocketEnabled\}/);
 const home=read('app/inicio/inicio.css');
 assert.match(home,/\[data-mobile-experience="classic"\][^\n]*\.inicio-hr-welcome/);
});
