import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {RELEASED_LOCALES} from '../lib/localization/release-policy.ts';import {authoredStrings,authoredStringAnalysis,audit,normalizedAuditPath,isLocalizationSource} from '../scripts/localization-audit.mjs';import {translator} from '../lib/localization/shared.ts';import {messageSection} from '../lib/localization/section.ts';
test('new visible labels and placeholders are detected, while form values and opaque code stay literal',()=>{
const found=authoredStrings('fixture.tsx','const x=<form><label>Una etiqueta nueva</label><input name="field" value="valor interno" placeholder="Describe tu caso"/><code>Texto de código</code><span translate="no">Nombre de persona</span></form>');assert.ok(found.includes('Una etiqueta nueva'));assert.ok(found.includes('Describe tu caso'));assert.ok(!found.includes('Texto de código'));assert.ok(!found.includes('Nombre de persona'));});
test('all detected authored strings are translated into every released language',()=>{
 const result=audit();
 // Keep the same zero-missing gate without formatting thousands of complete
 // scenario strings into an assertion diff and exhausting a CI worker's memory.
 for(const key of ['problems','warnings'])assert.equal(result[key].length,0,JSON.stringify({
  kind:key,total:result[key].length,sample:result[key].slice(0,10).map(p=>({...p,source:p.source.slice(0,180)}))
 }));
});
test('connector-only templates translate counts and never rewrite a name',()=>{
 const t=translator({'{0} de {1}':'{0} of {1}','de {0}':'from {0}','Tarjeta de {0}':'Card for {0}'});
 assert.equal(t('3 de 12'),'3 of 12');assert.equal(t('Tarjeta de Ana de León'),'Card for Ana de León');
 for(const name of ['María de Jesús López','de la Cruz','Ciudad de México','Equipo de Ventas'])assert.equal(t(name),name);
});
test('labels that change with the state are detected, and the shared components folder is audited',()=>{
 const found=authoredStrings('fixture.tsx',"const x=<div><button>{paused?'Reactivar':'Pausar'}</button><b className={on?'Activo':'Otro'}>{locale==='en'?'Products':'Productos'}</b></div>");
 for(const text of ['Reactivar','Pausar'])assert.ok(found.includes(text),text);
 for(const text of ['Products','Productos','Activo','Otro'])assert.ok(!found.includes(text),text);
 const files=fs.readdirSync('components/inventory').filter(name=>name.endsWith('.tsx'));
 // Each component translates its own output: a wrapper outside it never reaches nested components.
 for(const name of files)assert.match(fs.readFileSync('components/inventory/'+name,'utf8'),/<LocalizedClient>/,name);
 assert.ok(audit().pendingLocales.some(p=>p.file.startsWith('components/inventory/')));
});
test('a counter template matches numbers only, so whole labels keep their own translation',()=>{
 const t=translator({'{0} pendientes':'{0} pending','{0} equipos':'{0} teams'});
 assert.equal(t('3 pendientes'),'3 pending');assert.equal(t('1,204 equipos'),'1,204 teams');
 assert.equal(t('Recordatorios pendientes'),'Recordatorios pendientes');
});
test('everyday buttons and headings keep their reviewed English',()=>{
 const read=kind=>JSON.parse(fs.readFileSync(`lib/localization/en-${kind}.json`,'utf8'));
 const en=Object.assign({},...['ui','server','extension','social','mixed','suggestions','complete','screens'].map(read));
 for(const [source,text] of Object.entries({'Confirmar contraseña':'Confirm password','Cerrar sesión':'Sign out','Cancelar suscripción':'Cancel subscription','Facturación':'Billing','Puesto del caso':'Position in the case','Reembolsos':'Refunds','Lista':'List','Personas':'People','Marcar leído':'Mark as read'}))assert.equal(en[source],text,source);
});
test('languages outside the selector stay counted and every released one is audited',()=>{
 assert.deepEqual([...RELEASED_LOCALES],['es','en']);
 const result=audit(),blocking=new Set([...result.problems,...result.warnings].map(p=>p.locale));
 for(const lang of ['pt','fr'])assert.ok(!blocking.has(lang)&&result.pendingLocales.some(p=>p.locale===lang),lang);
 assert.ok(result.pendingLocales.every(p=>p.locale!=='en'));
});
test('every level has a complementary example, an error case, a variation and a primary resource',()=>{
 const examples=JSON.parse(fs.readFileSync('lib/learning-companions.json'));assert.equal(new Set(examples.flatMap(x=>x.levels)).size,15);
 for(const x of examples){assert.ok(x.steps.length>80);assert.ok(x.failure.length>80);assert.ok(x.challenge.length>50);assert.match(x.resource,/^https:\/\/(docs\.python\.org|git-scm\.com|www\.postgresql\.org|developer\.mozilla\.org)\//);for(const locale of ['en','pt','fr']){const dict=JSON.parse(fs.readFileSync(`lib/localization/${locale}-server.json`));for(const field of ['title','steps','failure','challenge']){assert.ok(dict[x[field]]);assert.deepEqual(dict[x[field]].match(/\d+(?:[.,]\d+)?/g)??[],x[field].match(/\d+(?:[.,]\d+)?/g)??[]);}}}
});
test('technical glossary preserves meaning and literal identifiers after catalog regeneration',()=>{
 const expected={en:{Funciones:'Functions','Ramas y merges':'Branches and merges',principiante:'beginner',examen:'exam'},pt:{Funciones:'Funções','Ramas y merges':'Branches e merges',principiante:'iniciante',examen:'exame'},fr:{Funciones:'Fonctions','Ramas y merges':'Branches et fusions',principiante:'débutant',examen:'examen'}};
 for(const lang of ['en','pt','fr']){const dict=JSON.parse(fs.readFileSync(`lib/localization/${lang}-curriculum.json`));for(const [key,value]of Object.entries(expected[lang]))assert.equal(dict[key],value);for(const code of ['activa AND plan_de_pago','activa OR plan_de_pago','NOT activa','h1','git commit','CI/CD'])assert.equal(dict[code],code);}
});
test('UI catalog stays within its transfer budget and supplemental lessons remain server-only',()=>{
 for(const locale of ['en','pt','fr']){const ui=JSON.parse(fs.readFileSync(`lib/localization/${locale}-ui.json`));assert.ok(Buffer.byteLength(JSON.stringify(ui))<230000,'UI catalog unexpectedly expanded');for(const example of JSON.parse(fs.readFileSync('lib/learning-companions.json')))assert.ok(!Object.hasOwn(ui,example.steps),'lesson content should not be serialized globally to visitors');}
});

test('localization audit handles Windows and POSIX separators consistently',()=>{
 const windows=(...parts)=>parts.join(String.fromCharCode(92));
 for(const file of ['app/components/localization/language-selector.tsx',windows('app','components','localization','language-selector.tsx'),'lib/localization/shared.ts',windows('lib','localization','shared.ts')])assert.equal(isLocalizationSource(file),true,file);
 for(const file of ['app/admin/page.tsx',windows('app','admin','page.tsx')])assert.equal(isLocalizationSource(file),false,file);
 assert.equal(normalizedAuditPath(windows('app','admin','page.tsx')),'app/admin/page.tsx');
});
test('screen catalog keeps every placeholder and leaves no empty translation',()=>{
 const slots=text=>(text.match(/\{\d+\}/g)??[]).sort().join();
 for(const locale of ['en','pt','fr'])for(const [source,text] of Object.entries(JSON.parse(fs.readFileSync(`lib/localization/${locale}-screens.json`,'utf8')))){
  assert.ok(text.trim(),source);assert.equal(slots(text),slots(source),source);
 }
});
test('client controls of people and Talent areas load their own section and translate themselves',()=>{
 for(const [route,section] of [['/asistencia/ausencias','people'],['/desempeno','people'],['/bi','people'],['/talent/planes','talent'],['/checkout','talent'],['/planes-empresa','talent'],['/bitacora','public'],['/tutor','help'],['/mobile/jornada','pocket'],['/teams/x/suite-360/atlas','suite360'],['/teams/x/people','teams'],['/prisma-evolution/qa','prisma'],['/admin/crm/talent','harkat'],['/admin/direccion','harkat'],['/admin/demo','demo'],['/admin/demo-links','admin'],['/admin/users','admin']])assert.equal(messageSection(route),section,route);
 const api=fs.readFileSync('app/api/localization/section/route.ts','utf8');for(const section of ['people','pocket','talent','suite360','harkat','demo'])assert.ok(api.includes(`'${section}'`),section);
 // The section files are generated at build time: check what they are built from, the form's own texts and the browser catalogs.
 const forms='app/asistencia/configuracion/forms.tsx',browserCatalogs=Object.assign({},...['ui','home','client-extension','social','mixed','suggestions','complete','screens'].map(k=>JSON.parse(fs.readFileSync(`lib/localization/en-${k}.json`,'utf8'))));
 assert.ok(authoredStrings(forms,fs.readFileSync(forms,'utf8')).includes('¿Cancelar este turno?'));assert.ok(browserCatalogs['¿Cancelar este turno?']);
 assert.match(fs.readFileSync('app/asistencia/configuracion/forms.tsx','utf8'),/confirm\(translated\("¿Cancelar este turno\?"\)\)/);
});
test('server-rendered markup stays out of the browser catalog, but its data and unwrapped files do not',async()=>{
 const {browserFiles,withoutServerMarkup}=await import('../scripts/localization-server-markup.mjs');
 const page=`import L from './components/localization/server';\nconst names=['Este dato viaja a la pantalla.'];\nexport default()=><L><p title="Título fijo">Texto fijo</p><Form items={names} hint="Pista de cliente"/></L>;`;
 const kept=authoredStrings('app/x.tsx',withoutServerMarkup('app/x.tsx',page)).join('|');
 assert.match(kept,/Este dato viaja a la pantalla/);assert.doesNotMatch(kept,/Texto fijo|Título fijo/);
 const plain=page.split('\n').slice(1).join('\n');assert.equal(withoutServerMarkup('app/x.tsx',plain),plain);
 const browser=browserFiles(['app','lib']);
 assert.ok(browser.has('app/asistencia/configuracion/forms.tsx'));assert.ok(!browser.has('app/(public)/terms/page.tsx'));
});
test('a bilingual t(es,en) text counts as English only with both literals and the same placeholders',()=>{
 const helper='export const t = (es: string, en: string): Text => ({es, en});\n';
 const read=call=>authoredStringAnalysis('lib/x.ts',helper+`export const a=${call};`);
 assert.deepEqual([...read("t('La cola del lunes','Monday queue')").paired],['La cola del lunes']);
 assert.ok(read("t('La cola del lunes','Monday queue')").strings.includes('La cola del lunes'));
 for(const call of ["t('La cola del lunes','')","t('La cola de {cliente}','The queue')","t('La cola del lunes',other)"])assert.equal(read(call).paired.size,0);
 assert.equal(authoredStringAnalysis('lib/x.ts',"const a=t('La cola del lunes','Monday queue');").paired.size,0);
});
