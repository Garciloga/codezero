/**
 * Editorial gap report for the public Garciloga corpus. Pure and read-only:
 * it only labels what the published pages do (or do not) document. It never
 * publishes anything and never concludes that a private module exists or works.
 */
import {auditSiteTopics} from './site-topic-audit.mjs';
import {normalizeText} from './site-brain.mjs';

const THIN_CHARACTERS=1500;
// Topics whose product surface is private/in-app. Missing public documentation
// is an editorial decision for the owner, never something Nara may fill in.
const PRIVATE_SURFACE=new Set(['harkat','time_tracking','time_off','presence','pocket','nara']);

export function buildEditorialReport(pages,{failedCases=[],at=new Date()}={}){
  const list=(Array.isArray(pages)?pages:[]).filter(p=>p&&typeof p.url==='string'&&typeof p.text==='string');
  const topics=auditSiteTopics(list,{at});
  const missing=topics.filter(t=>t.status==='not_documented').map(t=>({
    id:t.id,label:t.label,
    action:PRIVATE_SURFACE.has(t.id)
      ?'Sin documentación pública. Decisión editorial del propietario: publicar una página pública o dejarlo fuera del alcance de Nara. No se infiere desde el repositorio.'
      :'Sin documentación pública. Redactar contenido público si el tema debe poder consultarse.'
  }));
  const thin=list.filter(p=>p.text.length<THIN_CHARACTERS)
    .map(p=>({url:p.url,title:p.title,characters:p.text.length}))
    .sort((a,b)=>a.characters-b.characters);
  const titles=new Map();
  for(const p of list){
    const key=normalizeText(p.title);
    titles.set(key,[...(titles.get(key)||[]),p.url]);
  }
  const duplicateTitles=[...titles.values()].filter(urls=>urls.length>1);
  return {
    generatedFrom:'public_pages_only',pages:list.length,
    missingTopics:missing,thinPages:thin,duplicateTitles,
    unansweredReferenceQuestions:[...failedCases].map(c=>({id:c.id,module:c.module,actualStatus:c.actualStatus})),
    note:'Informe de apoyo para revisión editorial. No publica contenido ni afirma qué módulos privados existen.'
  };
}

export function renderEditorialReport(report,date){
  const lines=[`# Reporte editorial de Nara Native AI — ${date}`,'',
    `Generado solo desde ${report.pages} páginas públicas. ${report.note}`,'',
    '## Temas sin documentación pública',''];
  if(!report.missingTopics.length)lines.push('Ninguno.');
  for(const t of report.missingTopics)lines.push(`- **${t.label}** (\`${t.id}\`): ${t.action}`);
  lines.push('','## Páginas con poco contenido (< '+THIN_CHARACTERS+' caracteres)','');
  if(!report.thinPages.length)lines.push('Ninguna.');
  for(const p of report.thinPages)lines.push(`- ${p.url} — ${p.title} (${p.characters} caracteres)`);
  lines.push('','## Títulos duplicados','');
  if(!report.duplicateTitles.length)lines.push('Ninguno.');
  for(const urls of report.duplicateTitles)lines.push('- '+urls.join(', '));
  lines.push('','## Preguntas de referencia no respondidas correctamente','');
  if(!report.unansweredReferenceQuestions.length)lines.push('Ninguna.');
  for(const c of report.unansweredReferenceQuestions)lines.push(`- ${c.id} (${c.module}): ${c.actualStatus}`);
  return lines.join('\n')+'\n';
}
