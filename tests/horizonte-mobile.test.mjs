// Horizonte (móvil): la escena sigue al reloj real y nunca inventa horas ni permisos.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {clockHm,clockHms,clockShort,daySegments,greetingFor,horizonteCopy,sceneMode,shiftProgress,sunAngle} from '../lib/horizonte/scene.ts';
import {POCKET_TOOLS,QUICK_ACTIONS,pocketTool,quickActionsCopy} from '../lib/horizonte/quick-actions.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const at=h=>new Date(Date.UTC(2026,11,24,h)).toISOString();
const shift={startUtc:at(8),endUtc:at(16)};

test('el estado del reloj decide el paisaje; la hora solo cuenta sin jornada abierta',()=>{
 for(const hour of [3,12,22,null]){
  assert.equal(sceneMode('work',hour),'dia');
  assert.equal(sceneMode('break',hour),'pausa');
  assert.equal(sceneMode('done',hour),'noche');
 }
 assert.equal(sceneMode('off',12),'dia');
 assert.equal(sceneMode('off',22),'noche');
 assert.equal(sceneMode(null,null),'dia');
});
test('el sol sigue el turno y nunca sale de su recorrido',()=>{
 assert.equal(shiftProgress(shift,Date.parse(at(12))),.5);
 assert.equal(shiftProgress(shift,Date.parse(at(2))),0);
 assert.equal(shiftProgress(shift,Date.parse(at(23))),1);
 assert.equal(shiftProgress(null,0),null);
 assert.equal(shiftProgress({startUtc:'x',endUtc:'y'},0),null);
 assert.equal(sunAngle('dia',.5,null),0);
 assert.equal(sunAngle('dia',1,null),75);
});
test('formatos de tiempo',()=>{
 assert.equal(clockHm(13320),'3:42');
 assert.equal(clockHms(6737),'1:52:17');
 assert.equal(clockShort(1123),'18:43');
 assert.equal(clockShort(3600),'1:00:00');
 assert.equal(clockHm(-5),'0:00');
});
test('los tramos salen solo de marcas reales; sin marcas no hay barra',()=>{
 const now=Date.parse(at(13));
 assert.deepEqual(daySegments([],shift.endUtc,now),[]);
 const events=[{type:'BREAK_START',at:at(11)},{type:'CLOCK_IN',at:at(8)},{type:'BREAK_END',at:at(12)}];
 assert.deepEqual(daySegments(events,shift.endUtc,now).map(x=>[x.kind,(x.to-x.from)/36e5]),[['work',3],['break',1],['work',1],['left',3]]);
 assert.deepEqual(daySegments([...events,{type:'CLOCK_OUT',at:at(13)}],shift.endUtc,now).map(x=>x.kind),['work','break','work']);
});
test('cuatro idiomas con los mismos textos y saludo según el momento',()=>{
 const keys=Object.keys(horizonteCopy('es')).sort();
 for(const locale of ['en','pt','fr']){
  assert.deepEqual(Object.keys(horizonteCopy(locale)).sort(),keys);
  assert.ok(Object.values(horizonteCopy(locale)).every(Boolean));
 }
 const es=horizonteCopy('es');
 assert.equal(greetingFor(es,'break',12),es.pause);
 assert.equal(greetingFor(es,'work',9),es.morning);
 assert.equal(greetingFor(es,'work',21),es.night);
});
test('la presentación no registra marcas: usa el mismo reloj con sus bloqueos y permisos',()=>{
 const clock=read('app/horizonte/clock.tsx'),full=read('app/asistencia/checada.tsx'),free=read('app/inicio/free-home-clock.tsx');
 assert.doesNotMatch(clock,/fetch\(|\/api\//);
 const phone=full.slice(full.indexOf('if (compact && horizonte?.phone)'),full.indexOf('if (compact) return'));
 for(const part of ['disabled: resumeLocked','punch("CLOCK_IN")','punch("BREAK_END")','setAttest(true)','{attestForm}','{scanner}','unassignedQueueNotice'])assert.ok(phone.includes(part),part);
 assert.ok(!phone.includes('punch("CLOCK_OUT"'),'la salida siempre pasa por la confirmación');
 for(const action of ['clock_in','break_start','break_end','clock_out'])assert.ok(free.includes("clock('"+action+"')"),action);
});
test('solo cambia el teléfono y respeta movimiento reducido y alto contraste',()=>{
 const css=read('app/horizonte/horizonte.css'),mod=read('app/horizonte/horizonte.module.css');
 assert.match(css,/@media \(max-width:900px\), \(\(pointer:coarse\) and \(hover:none\) and \(max-width:1250px\)\)/);
 assert.match(mod,/prefers-reduced-motion/);
 assert.match(mod,/forced-colors/);
 assert.match(css,/data-mobile-keyboard="true"/);
});
test('acciones rápidas: atajos a herramientas reales de Pocket, en cuatro idiomas',()=>{
 const keys=Object.keys(quickActionsCopy('es')).sort();
 for(const locale of ['en','pt','fr'])assert.deepEqual(Object.keys(quickActionsCopy(locale)).sort(),keys);
 for(const action of QUICK_ACTIONS)assert.equal(pocketTool(new URL(action.href,'https://x.invalid').searchParams.get('accion')),action.id);
 assert.deepEqual([...QUICK_ACTIONS.map(a=>a.id)].sort(),[...POCKET_TOOLS].sort());
 assert.equal(pocketTool('otra'),null);assert.equal(pocketTool(null),null);
});
test('acciones rápidas: solo en Pocket y sin encender cámara ni micrófono desde la dirección',()=>{
 assert.match(read('app/layout.tsx'),/quickActions=\{pocketEnabled\}/);
 assert.match(read('app/components/support-launcher.tsx'),/quickActions&&authenticated&&mobileDock/);
 const kit=read('app/mobile/mobile-toolkit.tsx');
 const effect=kit.slice(kit.indexOf('const requested=pocketTool'),kit.indexOf('function choosePocket'));
 assert.ok(effect.includes('choosePocket(requested)'));
 assert.doesNotMatch(effect,/getUserMedia|startQR|record\(|\.start\(/);
});
test('pantallas interiores: marca de estilo en cada una y reglas solo para teléfono',()=>{
 for(const page of ['documentos/page.tsx','documentos/firmas/page.tsx','documentos/equipo/page.tsx','documentos/persona/[userId]/page.tsx','asistencia/ausencias/page.tsx','asistencia/ausencias/aprobaciones/page.tsx','time-off/ciclos/page.tsx','courses/page.tsx','courses/[slug]/page.tsx','practicar/page.tsx','positions/page.tsx','teams/[organizationId]/academy/page.tsx','detroid/page.tsx'])
  assert.ok(read('app/'+page).includes('data-hz-clean="secciones"'),page);
 for(const sheet of ['horizonte/inner.css','documentos/documentos.module.css','asistencia/ausencias/leave.module.css','asistencia/ausencias/executive.module.css','asistencia/ausencias/admin-executive.module.css','components/orbit-surface.module.css']){
  const css=read('app/'+sheet);
  // Every rule that carries the marker must live inside the phone media query, never outside it.
  const code=css.replace(/\/\*[\s\S]*?\*\//g,c=>' '.repeat(c.length));
  const first=code.indexOf('data-hz-clean="secciones"'),start=code.lastIndexOf('@media',first);
  assert.match(code.slice(start,start+100),/^@media ?\(max-width:900px\), ?\(\(pointer:coarse\) and \(hover:none\) and \(max-width:1250px\)\)/,sheet);
  assert.ok(start>=0,sheet);
  let depth=0,end=-1;
  for(let i=code.indexOf('{',start);i<code.length;i++){if(code[i]==='{')depth++;else if(code[i]==='}'&&--depth===0){end=i;break;}}
  assert.ok(end>0&&!code.slice(end+1).includes('data-hz-clean="secciones"'),sheet);
 }
});
test('Time Off: sin códigos internos en pantalla y «Por horas» solo si la política lo permite',()=>{
 const source=read('app/asistencia/ausencias/workspace.tsx');
 assert.equal(source.split('id: "HOURLY"').length-1,1);
 assert.match(source,/allowedHours \? \[\{ id: "HOURLY"/);
 assert.match(source,/No se pudo completar la operación\. Inténtalo de nuevo\./);
});
test('Módulos: todos los nombres, descripciones y categorías tienen inglés, portugués y francés',async()=>{
 const {MODULES_COPY,modulesText}=await import('../lib/horizonte/modules.ts');
 const {pocketTeamModules}=await import('../lib/pocket/team-modules.mjs');
 const catalogue=read('app/mobile/pocket-modules.tsx'),page=read('app/mobile/modulos/page.tsx');
 const texts=[...catalogue.matchAll(/(?:description|category):"([^"]+)"/g),...(catalogue+page).matchAll(/\btr\("([^"]+)"\)/g)].map(m=>m[1]);
 texts.push('Todos',...[...catalogue.matchAll(/canManageTimeOff\?"([^"]+)":"([^"]+)"/g)].flatMap(m=>[m[1],m[2]]),...[...catalogue.matchAll(/canRequestTimeOff\?"([^"]+)"/g)].map(m=>m[1]));
 texts.push(...pocketTeamModules({organizationId:'o',teamRole:'admin',canViewTimeTracking:true,canEditTimeTracking:true}).flatMap(m=>[m.name,m.description,m.category]));
 // Product names keep their name in every language.
 const names=[...catalogue.matchAll(/name:"([^"]+)"/g)].map(m=>m[1]).filter(name=>!['Clock In','Time Tracking','Time Off','Inventory 360°','Prisma'].includes(name));
 assert.ok(texts.length>30);
 for(const text of [...texts,...names])assert.ok(Object.hasOwn(MODULES_COPY,text)&&MODULES_COPY[text].every(Boolean),text);
 assert.equal(modulesText('en')('Buscar módulo'),'Search modules');
 assert.equal(modulesText('es')('Buscar módulo'),'Buscar módulo');
 assert.equal(modulesText('en')('Prisma'),'Prisma');
});
test('Prisma: en teléfono no se enlaza la academia, que solo está en la versión web',()=>{
 assert.match(read('app/components/detroid/orbit-prisma-panel.tsx'),/data-hz-desktop href="\/detroid\/academia"/);
 assert.match(read('app/detroid/experiencia/page.tsx'),/data-hz-desktop=\{item\.href==='\/detroid\/academia'/);
});
test('menú superior de Pocket: mismos textos en los cuatro idiomas y ninguno fijo en español',async()=>{
 const {pocketMenuCopy}=await import('../lib/horizonte/pocket-menu.ts');
 const keys=Object.keys(pocketMenuCopy('es')).sort();
 for(const locale of ['en','pt','fr']){
  assert.deepEqual(Object.keys(pocketMenuCopy(locale)).sort(),keys);
  assert.ok(Object.values(pocketMenuCopy(locale)).every(Boolean));
 }
 assert.equal(pocketMenuCopy('en').signOut,'Sign out');
 assert.doesNotMatch(read('app/components/pocket-employee-shell.tsx'),/>(?:Inicio|Mi jornada|Módulos|Perfil)</);
 assert.doesNotMatch(read('app/components/signout-button.tsx'),/>(?:Cerrar sesión|Sí, salir|Cancelar)</);
});
test('menú de Pocket: el texto claro no alcanza las superficies claras que se abren desde la barra',()=>{
 const css=read('app/design-system/emerald-premium-2.css');
 assert.match(css,/:is\(a, span, button\):not\(:where\(\.notification-popover \*, \.pill, \[role="group"\] button\[type="button"\]\)\) \{ color: #E3F3EC/);
 assert.match(css,/\.pocket-employee-header :is\(\.notification-popover, [^{]+\{ color: var\(--vivo-text\) !important/);
});
test('barra superior: translúcida, bajo la barra de estado y sin logo de empresa repetido',()=>{
 const css=read('app/horizonte/horizonte.css'),shell=read('app/journey-emerald-identity.css');
 assert.match(css,/\.vivo-sidebar::before\{[^}]*color-mix\(in srgb,var\(--hz-sky\) 68%,transparent\)[^}]*backdrop-filter:blur/);
 assert.match(css,/data-glass-effects="opaque"\][^{]*\.vivo-sidebar::before\{background:var\(--hz-sky\)/);
 assert.match(css,/\.vivo-company-brand--mobile\{display:none!important\}/);
 // WebView M136+ dibuja bajo la barra de estado: anular env() en Android encima el encabezado con la hora.
 assert.doesNotMatch(shell,/data-native-insets/);
 assert.match(shell,/padding-top:calc\(6px \+ env\(safe-area-inset-top,0px\)\)/);
});
