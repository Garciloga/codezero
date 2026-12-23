import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {glassModuleName,glassSections,GLASS_ACCOUNT_GROUP} from '../lib/glass-sidebar.ts';
import {availableWorkspaces,navigationForWorkspace} from '../lib/navigation-workspaces.ts';
import {MOBILE_OPERATIONAL_QUERY} from '../lib/mobile-operational-navigation.ts';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const bar=read('app/components/glass-sidebar.tsx');
const css=read('app/components/glass-sidebar.module.css');
const shell=read('app/components/vivo-shell.tsx');
const all={courses:true,workshops:true,courseAssignments:true,playbooks:true,league:true,ecosystem:true,roleTraining:true,prisma:true,prismaExperience:true,prismaAcademy:true,advanced:true,performance:true,timeTracking:true,inventoryAssets:true,inventoryOperations:true,talent:true};

test('the desktop bar shows exactly the authorized destinations of every role and space',()=>{
 for(const role of ['owner','admin','manager','supervisor','learner',null])for(const operatorRole of ['owner',null])for(const locale of ['es','en','pt','fr']){
  const config={...all,organizationId:role?'22222222-2222-4222-8222-222222222222':null,role,canViewTeams:false,operatorRole,locale};
  for(const space of availableWorkspaces(config)){
   const groups=navigationForWorkspace(config,space.id);
   const {sections,account}=glassSections(groups,locale);
   const shown=[...sections.flatMap(section=>section.groups),...(account?[account]:[])];
   assert.deepEqual(new Set(shown),new Set(groups));
   assert.equal(shown.length,groups.length,'no module is repeated');
   assert.ok(sections.every(section=>section.title&&section.groups.length));
  }
 }
});
test('unknown future modules stay visible and account links move to the profile menu',()=>{
 const groups=[{title:'NUEVO',items:[['A','/a','x']]},{title:GLASS_ACCOUNT_GROUP,items:[['Ajustes','/ajustes','settings']]}];
 const {sections,account}=glassSections(groups);
 assert.deepEqual(sections.map(section=>[section.id,section.groups[0].title]),[['services','NUEVO']]);
 assert.equal(account,groups[1]);
 assert.equal(glassModuleName('NUEVO'),'NUEVO');
 assert.equal(glassModuleName('INICIO','fr'),'Accueil');
});
test('phones keep their own header: the bar appears only outside the mobile query',()=>{
 assert.match(MOBILE_OPERATIONAL_QUERY,/max-width:900px/);
 assert.match(css,/^\.bar\{display:none\}/m);
 assert.match(css,/@media screen and \(min-width:1251px\), screen and \(min-width:901px\) and \(pointer:fine\), screen and \(min-width:901px\) and \(hover:hover\)/);
 assert.match(css,/\.vivo-shell > \.vivo-sidebar\):has\(\+ \.bar\)\{display:none!important\}/);
 assert.match(css,/data-focus-mode="on"\]\) > \.bar\{display:none\}/);
 assert.match(shell,/<GlassSidebar groups=\{groups\}/);
 assert.match(read('app/components/navigation-search.tsx'),/if\(!open&&!trigger\.current\?\.getClientRects\(\)\.length\)return;/);
});
test('the bar is operable by keyboard and does not prefetch or invent destinations',()=>{
 assert.equal((bar.match(/<Link /g)??[]).length,(bar.match(/<Link prefetch=\{false\}/g)??[]).length);
 assert.match(bar,/event\.key!=='Escape'/);
 assert.match(bar,/aria-expanded=\{compact\?panel\?\.key===group\.title:open\}/);
 assert.match(bar,/inert=\{!open\}/);
 for(const locale of ['es','en','pt','fr'])assert.match(bar,new RegExp('\\n '+locale+':\\{nav:'));
});
test('transparency, contrast, motion and custom palettes respect each person',()=>{
 for(const rule of ['prefers-reduced-transparency:reduce','prefers-contrast:more','prefers-reduced-motion:reduce','forced-colors:active','data-custom-palette="true"','data-glass-effects="opaque"'])assert.ok(css.includes(rule),rule);
 for(const file of ['app/components/orbit-surface.module.css','app/inicio/orbit-action-hub.module.css']){
  const block=read(file).split('Inicio · cristal flotante')[1];
  assert.match(block,/:not\(\[data-custom-palette="true"\]\)/);
  assert.match(block,/min-width:901px\) and \(pointer:fine\)/);
 }
});
