import fs from 'node:fs';
import path from 'node:path';
import {DASHBOARD_WIDGET_LABELS} from '../lib/localization/dashboard-widget-labels.ts';
import {PRODUCT_ROADMAP} from '../lib/product-roadmap.ts';
import {authoredStrings,catalogLiterals} from './localization-audit.mjs';
import {browserFiles,withoutServerMarkup} from './localization-server-markup.mjs';
// Harkat (commercial operation) and the private client demo are areas of their own size inside /admin.
const HARKAT_ADMIN=['crm','direccion','nara-sales'],DEMO_ADMIN=['demo'];
// Suite 360 is the largest company screen; the other team pages do not render it.
const TEAM_PAGES=fs.readdirSync('app/teams',{recursive:true}).map(name=>'app/teams/'+name).filter(name=>/\.tsx?$/.test(name)),SUITE_360=/^app\/teams\/\[organizationId\]\/suite-360\//;
const groups={mobile:['app/mobile/mobile-toolkit.tsx','app/mobile/mobile-notices.tsx','app/mobile/private-mobile-notes.tsx','app/mobile/mobile-video-recorder.tsx','app/mobile/mobile-support-evidence.tsx','app/mobile/mobile-push-settings.tsx','app/mobile/mobile-widget-settings.tsx','app/mobile/mobile-formal-evidence.tsx','lib/mobile-capabilities.ts'],prisma:['app/detroid','app/p0'].concat('app/prisma-evolution'),analytics:['app/components/orbit-heatmap.tsx','app/components/orbit-mobility.tsx','app/components/orbit-activity-charts.tsx','app/components/orbit-business-trends.tsx','app/components/orbit-chart.tsx'],common:['app/error.tsx','app/components/vivo-shell.tsx','app/components/localization/language-selector.tsx','app/components/profile-avatar.tsx','app/components/appearance-provider.tsx','app/components/support-launcher.tsx','app/components/announcement-banners.tsx','app/components/support-session-banner.tsx','app/components/analytics-consent-controls.tsx','app/components/navigation-feedback.tsx'],people:['app/asistencia','app/desempeno','app/documentos','app/gastos','app/viajes','app/offboarding','app/offline','app/inventario','app/ajustes','app/mi-trabajo','app/retro','app/one-on-one','app/bi','app/notifications','app/time-off','app/organizations'],pocket:['app/mobile'],talent:['app/talent','app/screening','app/consentimiento','app/referencia','app/portal-verificaciones','app/service-360','app/checkout','app/planes-empresa'],public:['app/components/public-header.tsx','app/components/public-footer.tsx','app/components/company-demo.tsx','app/(public)'],focus:['app/(public)/experience-preview','app/(public)/practice-preview','app/pasaporte','app/practicar','app/practice','app/simulator','app/diferenciadores','app/components/focus-session.tsx','app/components/mobile-tabs.tsx'],learning:['app/inicio','app/positions','app/dashboard','app/learn','app/role-training','app/competencies','app/certificates','app/community','app/mentoring','app/employment-kit','app/workshops','app/courses','app/resources','app/growth','app/oportunidades'],teams:TEAM_PAGES.filter(p=>!SUITE_360.test(p)),suite360:TEAM_PAGES.filter(p=>SUITE_360.test(p)).concat('app/analytics/prisma'),internal:['app/internal'],admin:fs.readdirSync('app/admin').filter(name=>!HARKAT_ADMIN.includes(name)&&!DEMO_ADMIN.includes(name)).map(name=>'app/admin/'+name),harkat:HARKAT_ADMIN.map(name=>'app/admin/'+name),demo:DEMO_ADMIN.map(name=>'app/admin/'+name).concat('app/demo-prisma'),help:['app/help','app/news','app/profile','app/nara','app/tutor','app/skillproof','app/tutor-preview','app/modules','app/certificate','app/diplomas','app/reset-password','app/role-skills','app/tool-labs','app/suite-desarrollo','app/customer-success','app/decisions']};
// FocusHome is rendered and translated on the server; its interactive child is scanned under app/components.
// Prisma conversations carry inline per-locale copy and chapter rubrics are long assessment text
// served from the server catalogs; neither belongs in the client prisma section (230 KB budget).
const serverRenderedOnly=new Set(['app/inicio/focus-home.tsx','lib/draft-expanded-curriculum.ts','lib/draft-branch-scenarios.ts','lib/prisma-conversation/catalog.ts','lib/detroid/chapter-rubrics.ts','app/teams/[organizationId]/impact/page.tsx','app/teams/[organizationId]/one-on-ones/page.tsx','app/teams/[organizationId]/enterprise-projects/page.tsx','app/teams/[organizationId]/growth-plan/page.tsx'].map(p=>path.resolve(p)));
// Practice-only study aids (Bloque 2) ship with /practice in the focus catalog, not every learning page.
// learning follows imports from its own routes (see messageSection) instead of all app/components,
// which kept every catalog string in it and pushed fr past SECTION_CATALOG_BUDGET.
const focusOnly=new Set(['app/components/academic-microlearning.tsx','app/components/spaced-review.tsx','lib/academic-microlearning.ts','lib/spaced-review.ts'].map(p=>path.resolve(p)));
// Mis oportunidades ships only with its own route (learning), not with every app/components scan.
const learningOnly=new Set(['app/components/opportunities-board.tsx','lib/opportunities.ts','lib/opportunities-tax.ts'].map(p=>path.resolve(p)));
// Public editorial components do not belong to the admin/help bundle scans.
const publicOnly=new Set(['app/components/product-overview.tsx','app/components/product-pillars.tsx','app/components/product-walkthrough.tsx','app/components/release-roadmap.tsx','lib/product-status.ts'].map(p=>path.resolve(p)));
// The admin scan includes the components directory, but never renders public chrome or the company illustration.
// Public practice previews ship their case content with the focus catalog (see messageSection).
const focusPreview=new Set(['app/(public)/experience-preview','app/(public)/practice-preview'].map(p=>path.resolve(p)));
const adminExcluded=new Set(['app/components/public-header.tsx','app/components/public-footer.tsx','app/components/company-demo.tsx'].map(p=>path.resolve(p)));
const inBrowser=browserFiles(['app','components','lib']);
// Case and course bodies reach these areas only through server-rendered pages, which use the server catalogs.
const serverBodies=/^lib\/(?:detroid\/scenarios\/chapter-\d+|role-training-content|professional-route-content|career-learning-content|customer-success-practical-case|customer-success-course|workplace-practice-content|grc-content|growth-content|weekly-cases)\.ts$/;
const guideBodies=/^lib\/usage-guides\//;
const bodyGroups=new Set(['teams','suite360','people','pocket','talent','public','admin','harkat','demo']);
const reviewed=new Set(['ui','home','client-extension','social','mixed','suggestions','complete','screens'].flatMap(k=>Object.keys(JSON.parse(fs.readFileSync(`lib/localization/en-${k}.json`)))));
// Only for released languages: the pending ones would outgrow the section budget with words nobody can select yet.
function keysFor(roots,group,literals=false){const keys=new Set(),seen=new Set();function visit(p){if(!fs.existsSync(p)||seen.has(p)||guideBodies.test(path.relative('.',p))||(bodyGroups.has(group)&&serverBodies.test(path.relative('.',p))&&!inBrowser.has(path.relative('.',p)))||(group==='public'&&focusPreview.has(path.resolve(p)))||serverRenderedOnly.has(path.resolve(p))||(group!='public'&&publicOnly.has(path.resolve(p)))||(group==='admin'&&adminExcluded.has(path.resolve(p)))||(group!=='focus'&&focusOnly.has(path.resolve(p)))||(group!=='learning'&&learningOnly.has(path.resolve(p))))return;seen.add(p);if(fs.statSync(p).isDirectory()){for(const e of fs.readdirSync(p))visit(path.join(p,e));return;}if(!/\.(tsx|ts|mjs)$/.test(p)||/\.test\.mjs$/.test(p)||p.includes('/localization/'))return;const src=fs.readFileSync(p,'utf8'),sent=inBrowser.has(path.relative('.',p))?src:withoutServerMarkup(p,src);for(const k of authoredStrings(p,sent))keys.add(k);if(literals)for(const k of catalogLiterals(sent,reviewed))keys.add(k);for(const m of src.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)){const base=path.resolve(path.dirname(p),m[1]);for(const suffix of ['','.ts','.tsx','/index.ts','/index.tsx'])if(fs.existsSync(base+suffix)&&fs.statSync(base+suffix).isFile()){visit(base+suffix);break;}}}for(const root of roots)visit(root);return keys;}
// Analytics translates explicit t('key') calls and fixed labels on canonical
// DTOs. Generic authored-string heuristics alone miss short labels like "Nivel"
// or metrics selected dynamically through t(measure.label).
const ANALYTICS_DTO_LABELS=[
 'Completadas','Pendientes','Sin clasificación canónica',
 'Usuarios activos al corte','Usuarios registrados al corte',
 'Eventos de actividad','Personas activas en plantilla','personas','eventos',
];
const common=keysFor(groups.common,'common',true);
// Shared fields (app/ui) appear in every section; short labels like "Opcional" escape the authored-string heuristics.
for(const file of fs.readdirSync('app/ui').filter(name=>name.endsWith('.tsx')))
 for(const match of fs.readFileSync('app/ui/'+file,'utf8').matchAll(/\bt\(\s*(['"])([^'"]+)\1\s*\)/g))common.add(match[2]);
const summaries={};
for(const locale of ['en','pt','fr']){const full=Object.assign({},...['ui','home','client-extension','social','mixed','suggestions','complete','screens'].map(k=>JSON.parse(fs.readFileSync(`lib/localization/${locale}-${k}.json`))));if(locale==='pt')Object.assign(full,JSON.parse(fs.readFileSync('lib/localization/pt-br-release-overrides.json')));summaries[locale]={before:Buffer.byteLength(JSON.stringify(full))};for(const [group,roots]of Object.entries(groups)){const keys=group==='analytics'?new Set():keysFor(roots,group,locale==='en');
 if(group==='analytics'){
  for(const label of ANALYTICS_DTO_LABELS)keys.add(label);
  // The interactive copy uses a deliberately literal t('...') grammar.
  // Include even short keys that Spanish-word heuristics cannot recognize.
  for(const file of roots){
   const src=fs.readFileSync(file,'utf8');
   for(const key of authoredStrings(file,src))keys.add(key);
   for(const match of src.matchAll(/\bt\(\s*(['"])([^'"]+)\1\s*\)/g))keys.add(match[2]);
  }
 }
 if(group==='learning')for(const label of Object.values(DASHBOARD_WIDGET_LABELS))keys.add(label);for(const item of PRODUCT_ROADMAP)for(const field of ['label','audience','detail','gate'])keys.add(item[field]);for(const k of common)keys.add(k);// Pocket tools were authored in the extension catalog; only their own section carries it.
 if(group==='mobile')for(const file of roots)for(const match of fs.readFileSync(file,'utf8').matchAll(/\bt\(\s*(?:"([^"]+)"|'([^']+)')\s*\)/g))keys.add(match[1]??match[2]);
 const source=group==='mobile'?{...full,...JSON.parse(fs.readFileSync(`lib/localization/${locale}-extension.json`))}:full;
 const dict=Object.fromEntries(Object.entries(source).filter(([k])=>keys.has(k)));const bytes=Buffer.byteLength(JSON.stringify(dict));summaries[locale][group]=bytes;if(group==='public'&&bytes>=summaries[locale].before/2)throw Error('PUBLIC_CATALOG_BUDGET');if(bytes>230000)throw Error('SECTION_CATALOG_BUDGET '+locale+' '+group+' '+bytes);fs.mkdirSync('lib/localization/sections',{recursive:true});fs.writeFileSync(`lib/localization/sections/${locale}-${group}.json`,JSON.stringify(dict)+'\n');}}
fs.writeFileSync('docs/localization-section-sizes.json',JSON.stringify(summaries,null,2)+'\n');console.log(summaries);


