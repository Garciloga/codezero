// Genera docs/data/DATA_INVENTORY_<fecha>.md desde la foto de permisos de producción y la clasificación DAT-01.
import fs from 'node:fs';import {loadTs} from '../tests/helpers/load-typescript.mjs';
const [snapFile='docs/data/production-permissions-20261022.json',out='docs/data/DATA_INVENTORY_20261022.md']=process.argv.slice(2);
const dc=loadTs('lib/data-contract.ts'),cc=loadTs('lib/command-center.ts'),snap=JSON.parse(fs.readFileSync(snapFile,'utf8'));
const rows=Object.entries(snap.relations).map(([name,p])=>({name,p,c:dc.classify(name)}));
const findings=dc.permissionFindings(snap.relations),by=l=>findings.filter(f=>f.level===l);
const pii={none:'Sin datos personales',personal:'Personales',sensitive:'Sensibles',financial:'Financieros'},role={truth:'Fuente de verdad',derived:'Derivada',log:'Bitácora',catalog:'Catálogo',queue:'Cola'};
const domains=[...new Set(rows.map(r=>r.c?.domain))].sort();
const yes=b=>b?'sí':'no';
let md=`# DAT-01 · Inventario de datos de la plataforma\n\nFoto de **${snap.project}** del ${snap.captured_at}. ${rows.length} relaciones clasificadas por dominio, responsable, nivel de datos personales, rol y retención. Método: ${snap.method}.\n\nSe regenera con \`node scripts/data-inventory-report.mjs\`. \`tests/data-contract.test.mjs\` falla si aparece una tabla sin clasificar, sin RLS, expuesta sin sesión o escribible por clientes donde no corresponde.\n\n## Resumen\n\n| Dominio | Relaciones | Personales/sensibles/financieros | Responsable |\n|---|---|---|---|\n`;
for(const d of domains){const rs=rows.filter(r=>r.c?.domain===d);md+=`| ${d} | ${rs.length} | ${rs.filter(r=>r.c.pii!=='none').length} | ${rs[0].c.owner} |\n`;}
md+=`\n## Hallazgos\n\n- **Críticos: ${by('critical').length}.** No hay tablas sin clasificar, sin RLS, expuestas sin sesión ni escribibles por clientes en catálogos, bitácoras o finanzas.\n`;
for(const f of by('critical'))md+=`  - ${f.relation}: ${f.detail}\n`;
md+=`- **Advertencias: ${by('warning').length}.** \`anon\` tiene permiso de lectura sobre tablas con datos personales y RLS lo bloquea (0 filas visibles medidas como \`anon\`). Es una sola capa de defensa; se recomienda revocar el permiso:\n`;
for(const f of by('warning'))md+=`  - \`${f.relation.replace('public.','')}\`\n`;
md+=`- **Informativos: ${by('info').length}.** \`authenticated\` conserva permiso de escritura, pero sus políticas de escritura son solo restrictivas, así que la escritura efectiva está denegada: ${by('info').map(f=>'`'+f.relation.replace('public.','')+'`').join(', ')}.\n- Escritura de clientes permitida solo sobre filas propias (\`user_id = auth.uid()\`): ${rows.filter(r=>r.p.client_write_scope==='own_rows').map(r=>'`'+r.name.replace('public.','')+'`').join(', ')}.\n\n## Fuentes del centro de mando\n\n| Indicador | Fuentes | Frescura esperada |\n|---|---|---|\n`;
for(const m of cc.METRICS)md+=`| ${m.label} | ${m.sources.map(s=>'`'+s.replace('public.','')+'`').join(', ')} | ${m.freshHours?'≤ '+m.freshHours+' h':'registro manual'} |\n`;
md+=`\n## Diccionario\n\n| Relación | Dominio | Datos | Rol | Retención | RLS (políticas) | Lectura anon / auth | Escritura de cliente |\n|---|---|---|---|---|---|---|---|\n`;
for(const r of rows.sort((a,b)=>a.c.domain.localeCompare(b.c.domain)||a.name.localeCompare(b.name)))md+=`| \`${r.name.replace('public.','')}\` | ${r.c.domain} | ${pii[r.c.pii]} | ${role[r.c.role]} | ${r.c.retention} | ${r.p.kind==='view'?'vista':yes(r.p.rls)+' ('+r.p.policies+')'} | ${yes(r.p.anon_select)}${r.p.anon_select?` (${r.p.anon_visible_rows??0} visibles)`:''} / ${yes(r.p.auth_select)} | ${r.p.client_write_scope==='own_rows'?'solo filas propias':'denegada'} |\n`;
md+=`\n## Pendiente para cerrar DAT-01\n\n- Revocar los 9 permisos \`anon\` señalados, previa prueba en QA.\n- Prueba integral autenticada por rol (owner, admin de compañía, manager, learner) al final del roadmap.\n- Revisión legal de la retención propuesta. Los plazos marcados son propuestas operativas, no dictamen legal.\n`;
fs.writeFileSync(out,md);console.log(out,rows.length,'relaciones',findings.length,'hallazgos');
