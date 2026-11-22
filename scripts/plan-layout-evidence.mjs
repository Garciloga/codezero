// Genera evidencia determinista de la distribución por plan × rol × estado (sin red, sin datos reales).
// Uso: node scripts/plan-layout-evidence.mjs > docs/commercial/GARCILOGA_360_BLOQUE1_EVIDENCIA_DISTRIBUCION.md
import {composeLayout} from '../lib/plan-layout-composer.ts';
import {PROPOSED_PLANS} from '../lib/plan-layout-catalog.ts';
import {quote} from '../lib/plan-quote.ts';
const T='/teams/00000000-0000-4000-8000-000000000000';
// Destinos de ejemplo que el servidor podría autorizar; el compositor nunca añade otros.
const AUTH=[{title:'x',items:[['Inicio','/inicio'],['Personas',T+'/people'],['Asistencia','/asistencia'],['Time Off','/time-off'],['Desempeño','/desempeno'],['Prisma','/detroid'],['Cursos','/courses'],['Carrera','/plan-90'],['Habilidades','/competencies'],['Analytics','/analytics'],['Talent','/talent/buscar'],['Screening','/screening'],['Permisos',T+'/permissions'],['Mi plan',T+'/mi-plan'],['Ayuda','/help'],['Admin','/admin'],['Finanzas','/talent/finance']].map(([l,h])=>[l,h,''])}];
const ctx=o=>({session:'resolved',organizationId:'org',plan:null,contract:'verified',role:'admin',entitlements:[],seats:{purchased:5,assigned:5,userHasSeat:true},flags:{},locale:'es-MX',theme:'system',proposedPlansActive:true,...o});
const row=(name,c)=>{const l=composeLayout(AUTH,ctx(c));return `| ${name} | ${l.state} | ${l.sidebar.map(s=>s.title).join(' → ')||'—'} | ${l.settingsSections.join(', ')} |`;};
const out=['# Evidencia de distribución — Bloque 1','','Generado por `scripts/plan-layout-evidence.mjs` con destinos de ejemplo. Determinista; no usa red ni datos reales. **Precios aprobados (OWNER-APPROVAL-2026-11-20), aún no cobrables.**','','## Plan × rol (planes propuestos activados en simulación)','','| Caso | Estado | Menú | Ajustes |','|---|---|---|---|'];
for(const p of PROPOSED_PLANS.filter(p=>p.audience==='company'))for(const role of ['owner','manager','employee','guest'])out.push(row(`${p.name} · ${role}`,{plan:p.key,role}));
out.push('','## Estados y casos límite','','| Caso | Estado | Menú | Ajustes |','|---|---|---|---|');
out.push(row('Contrato vigente (pro) · owner',{plan:'pro',role:'owner'}));
out.push(row('Contrato vigente (pro) · employee',{plan:'pro',role:'employee'}));
out.push(row('Plan propuesto sin activar (core) · owner',{plan:'core',role:'owner',proposedPlansActive:false}));
out.push(row('Contrato no verificable · owner',{plan:'pro',contract:'unverified',role:'owner'}));
out.push(row('Contrato vencido · owner',{plan:'pro',contract:'expired',role:'owner'}));
out.push(row('Workforce · employee sin seat',{plan:'workforce',role:'employee',seats:{purchased:5,assigned:5,userHasSeat:false}}));
out.push(row('Workforce · Clock In apagado por flag',{plan:'workforce',role:'admin',flags:{clockin:false}}));
out.push(row('Sesión sin resolver',{session:'loading'}));
out.push('','Nunca aparecen: Administrar Garciloga (`/admin`), Finanzas internas (`/talent/finance`) ni Screening (sin UI publicada).','','## Cotización simulada (10 seats)','','| Plan | Anual: total con IVA | Mensual: total con IVA |','|---|---:|---:|');
const mxn=c=>(c/100).toLocaleString('es-MX',{style:'currency',currency:'MXN'});
for(const p of PROPOSED_PLANS.filter(p=>p.audience==='company'&&p.monthlyCents>0))out.push(`| ${p.name} | ${mxn(quote(p.key,10,'annual').totalCents)} | ${mxn(quote(p.key,10,'monthly').totalCents)} |`);
console.log(out.join('\n'));
