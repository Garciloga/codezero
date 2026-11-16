/**
 * Nara's own brain (Layer 1): redaction, identity, brain interface, self-knowledge,
 * learning proposals, migration shape and provider isolation. No network, no database.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {redactQuestionForMemory,memoryReason,PLACEHOLDERS,MEMORY_RETENTION_DAYS} from '../lib/nara/question-memory.mjs';
import {NARA_IDENTITY,NARA_IDENTITY_VERSION,NARA_DISCLOSURE,saludo,presentacion,noSe,derivar,ofrecerAlternativas,razonDeDerivacion} from '../lib/nara/identity.ts';
import {getBrain,setBrain,resetBrain,statisticalBrain,NO_SOURCE} from '../lib/nara/brain.ts';
import {describeKnowledge,selfKnowledgeIntent,summarizeFeedback,summarizeGaps,summarizeIndex,MIN_VOTES_FOR_RATE} from '../lib/nara/self-knowledge.mjs';
import {clusterQuestions,buildReport,proposeGuideCandidates,proposeSourceWeights,proposeSynonyms,weightFromVotes,MIN_REPORT_COUNT} from '../lib/nara/learning.mjs';
import {LEARNED_SYNONYMS,LEARNED_SOURCE_WEIGHTS,WEIGHT_MAX,WEIGHT_MIN,MAX_ALTERNATIVES} from '../lib/nara/learned-lexicon.mjs';
import {querySiteCorpus,trainSiteCorpus,siteAnswerTrained,searchTerms} from '../lib/nara/site-retrieval-v2.mjs';
import {guidePages,ask} from './helpers/usage-guides-corpus.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

/* ---------------- (g) PII redaction ---------------- */
const PII_CASES=[
  ['Me llamo Juan Pérez, ¿cómo cambio mi contraseña?',['juan','perez']],
  ['¿Mi correo juan.perez@empresa.com ya está dado de alta?',['juan','empresa.com','@']],
  ['Llámame al 55 1234 5678 para saber cómo checar',['5512','1234','5678']],
  ['Mi teléfono es +52 33 1234 5678, ¿cómo cambio mi perfil?',['1234','5678','52']],
  ['¿Dónde veo el folio 8f14e45f-ceea-467a-9575-9d6d1b1c1f2d?',['8f14e45f','ceea']],
  ['¿Mi RFC GALO850101ABC aparece en el contrato?',['galo','850101']],
  ['Mi CURP es GALO850101HJCRRS09, ¿cómo descargo mis datos?',['galo','850101','hjcr']],
  ['Entra a https://miempresa.com/panel/usuario/42 y dime cómo firmo',['https','miempresa','panel']],
  ['Soy Mariana y no puedo ver las vacaciones de Carlos Ruiz',['mariana','carlos','ruiz']],
  ['Hola Pedro, cómo pido vacaciones',['pedro']],
  ['¿Cómo checo entrada en la sucursal de Guadalajara?',['guadalajara']],
  ['Mi folio 123456 de la solicitud no aparece',['123456']],
  ['El token sk_live_abcdefghijk123456 no funciona al checar',['sk_live','abcdefghijk']],
  ['Mi número de empleado E-48213 no abre Time Off',['48213']]
];
for(const [question,forbidden] of PII_CASES){
  test(`redaction removes personal data: ${question.slice(0,48)}…`,()=>{
    const r=redactQuestionForMemory(question);
    const out=r.text;
    for(const bit of forbidden)assert.ok(!out.includes(bit.toLowerCase()),`«${bit}» survived in «${out}»`);
    assert.doesNotMatch(out,/[0-9@:/\\]/,'digits or symbols survived');
    if(r.storable)assert.match(out,/^[a-z ]+$/,'stored text must be plain lowercase letters and spaces');
  });
}
test('redaction output is always safe to store (property check over many inputs)',()=>{
  const samples=['a@b.co','12345','¿Cómo?','Juan','xnumerox xnumerox','https://x.io','abc-def-ghi-jkl-mno-pqr1','Ana López 3312345678 ana@x.mx cómo firmo mi acuse'];
  for(const text of samples){
    const r=redactQuestionForMemory(text);
    if(r.storable){assert.match(r.text,/^[a-z]+( [a-z]+){2,}$/);assert.ok(r.text.length<=140);}
    else assert.equal(r.text,'');
  }
});
test('product vocabulary and plain questions are kept',()=>{
  const r=redactQuestionForMemory('¿Cómo apago las notificaciones de Time Off en Android?');
  assert.equal(r.storable,true);
  assert.equal(r.text,'como apago las notificaciones de time off en android');
  assert.deepEqual(r.redactions,[]);
});
test('too short, empty, oversized or mostly-redacted questions are not stored',()=>{
  for(const q of ['','   ',null,undefined,42,'¿Cuánto?','Juan','¿12345 67890?','x'.repeat(300)])
    assert.equal(redactQuestionForMemory(q).storable,false,String(q).slice(0,20));
});
test('only unanswered or low-confidence outcomes are remembered, never good answers',()=>{
  assert.equal(memoryReason({status:'insufficient_evidence'},{level:'none'}),'sin_respuesta');
  assert.equal(memoryReason({status:'grounded_excerpt'},{level:'low'}),'baja_confianza');
  assert.equal(memoryReason({status:'grounded_excerpt'},{level:'moderate'}),null);
  assert.equal(memoryReason(null,null),null);
  assert.equal(MEMORY_RETENTION_DAYS,90);
  assert.equal(Object.keys(PLACEHOLDERS).length,5);
});

/* ---------------- (e) identity ---------------- */
test('identity is fixed, versioned and states what Nara is',()=>{
  assert.match(NARA_IDENTITY_VERSION,/^\d{4}-\d{2}-\d{2}\.\d+$/);
  assert.equal(NARA_IDENTITY.name,'Nara');
  assert.deepEqual([...NARA_IDENTITY.tone.traits],['cercano','claro','profesional']);
  assert.equal(NARA_IDENTITY.tone.language,'español de México');
  assert.ok(Object.isFrozen(NARA_IDENTITY)&&Object.isFrozen(NARA_IDENTITY.tone));
  assert.match(NARA_DISCLOSURE,/asistente automático de Garciloga/);
  assert.match(NARA_DISCLOSURE,/páginas públicas verificadas/);
  assert.match(NARA_IDENTITY.independence,/código y la base de datos de Garciloga/);
  assert.match(NARA_IDENTITY.independence,/no sirve para entrenar modelos ajenos/);
});
test('templates are deterministic and never invent data',()=>{
  assert.equal(saludo(),saludo());assert.equal(presentacion(),presentacion());assert.equal(noSe(),noSe());
  assert.match(saludo(),/asistente automático de Garciloga/);
  assert.match(presentacion(),/No soy una persona/);
  assert.doesNotMatch(noSe()+saludo()+presentacion(),/\d/,'templates carry no numbers or invented facts');
  assert.match(ofrecerAlternativas([]),/otras palabras/);
  assert.match(ofrecerAlternativas([{title:'A',url:'u'},{title:'B',url:'u'},{title:'C',url:'u'},{title:'D',url:'u'}]),/A; B; C\./);
});
test('Nara hands over to a person for every reason it can describe',()=>{
  for(const reason of ['sin_evidencia','dato_privado','politica_de_empresa','no_me_sirvio','baja_confianza']){
    const h=derivar(reason);assert.equal(h.reason,reason);assert.ok(h.message.length>20);assert.equal(h.ticketPath,'/help/tickets');
  }
  assert.equal(razonDeDerivacion({status:'insufficient_evidence'}),'sin_evidencia');
  assert.equal(razonDeDerivacion({status:'grounded_excerpt',confidenceLevel:'low'}),'baja_confianza');
  assert.equal(razonDeDerivacion({status:'grounded_excerpt',confidenceLevel:'moderate'}),null);
  assert.equal(razonDeDerivacion({status:'grounded_excerpt',companyPolicy:true}),'politica_de_empresa');
  assert.equal(razonDeDerivacion({status:'insufficient_evidence',privateQuestion:true}),'dato_privado');
});

/* ---------------- Layer 2 interface + default engine ---------------- */
test('the brain understands greetings, identity and self-knowledge without hijacking real questions',()=>{
  const b=getBrain();
  assert.equal(b.entender('¡Hola!').intencion,'saludo');
  assert.equal(b.entender('Buenos días Nara').intencion,'saludo');
  assert.equal(b.entender('¿Quién eres?').intencion,'identidad');
  assert.equal(b.entender('¿Usas ChatGPT?').intencion,'identidad');
  assert.equal(b.entender('¿Qué sabes?').intencion,'autoconocimiento_sabes');
  assert.equal(b.entender('¿Qué no sabes?').intencion,'autoconocimiento_no_sabes');
  assert.equal(b.entender('¿De qué puedes hablar?').intencion,'autoconocimiento_sabes');
  for(const real of ['¿Qué sabes de Garciloga Prisma?','¿Qué es Garciloga?','¿Cómo pido vacaciones?','¿Qué temas incluye el programa de Customer Success?']){
    const u=b.entender(real);assert.equal(u.intencion,'consulta',real);assert.ok(u.terminos.length>0);
  }
  assert.equal(b.entender('¿Cuántos días de vacaciones me tocan?').reglaDeEmpresa,true);
});
test('every kind of reply carries the disclosure and is not generative',()=>{
  const b=getBrain();
  const base=text=>b.responder({entendimiento:b.entender(text),paginas:guidePages});
  for(const text of ['Hola','¿Quién eres?','¿Cómo pido vacaciones?','¿Cuál es la capital de Francia?']){
    const r=base(text);
    assert.match(r.nara.disclosure,/asistente automático de Garciloga/);
    assert.match(r.nara.shortDisclosure,/páginas públicas verificadas/);
    assert.equal(r.nara.identityVersion,NARA_IDENTITY_VERSION);
    assert.equal(r.generative,false);
  }
  assert.equal(base('Hola').kind,'saludo');
  assert.equal(base('¿Quién eres?').answerMode,'identity');
  assert.match(base('¿Quién eres?').answer,/No soy una persona/);
});
test('an abstention says it does not know, offers alternatives and a person',()=>{
  const b=getBrain();
  const r=b.responder({entendimiento:b.entender('¿Cómo apago las alertas de horas extra del tablero?'),paginas:guidePages});
  if(r.status==='insufficient_evidence'){
    assert.equal(r.nara.framing.noSe,noSe());
    assert.equal(r.nara.framing.handoff.reason,'sin_evidencia');
  }
  const none=b.responder({entendimiento:b.entender('¿Cuál es la capital de Francia?'),paginas:guidePages});
  assert.equal(none.status,'insufficient_evidence');
  assert.equal(none.nara.framing.noSe,noSe());
  assert.equal(none.nara.framing.handoff.reason,'sin_evidencia');
  assert.equal(none.confidence.level,'none');
});
test('a company-rule question gets the hand-off to its HR, never a made-up number',()=>{
  const b=getBrain();
  const r=b.responder({entendimiento:b.entender('¿Cuántos días de vacaciones me tocan?'),paginas:guidePages});
  assert.equal(r.nara.framing.handoff?.reason,'politica_de_empresa');
});
test('aprender only returns anonymous, redacted effects',()=>{
  const b=getBrain();
  assert.deepEqual(b.aprender({tipo:'voto',fuente:'https://garciloga.com/guias/pedir-vacaciones',sirvio:false}),
    {aceptado:true,guardar:{kind:'voto',fuente:'https://garciloga.com/guias/pedir-vacaciones',sirvio:false}});
  assert.deepEqual(b.aprender({tipo:'voto',fuente:null,sirvio:true}).guardar,{kind:'voto',fuente:NO_SOURCE,sirvio:true});
  for(const bad of ['https://evil.example/x','http://garciloga.com/x','https://garciloga.com.evil.io/x','https://garciloga.com/api/secret','javascript:alert(1)','https://garciloga.com/a?token=1'])
    assert.equal(b.aprender({tipo:'voto',fuente:bad,sirvio:true}).aceptado,false,bad);
  const q=b.aprender({tipo:'sin_respuesta',pregunta:'Me llamo Juan, ¿cómo apago las alertas de 3 correos?'});
  assert.equal(q.aceptado,true);
  assert.deepEqual(Object.keys(q.guardar).sort(),['kind','motivo','texto']);
  assert.doesNotMatch(q.guardar.texto,/juan|\d/);
  assert.equal(b.aprender({tipo:'sin_respuesta',pregunta:'mi contraseña es hunter22 y no entra'}).razon,'pregunta_no_permitida');
  assert.equal(b.aprender({tipo:'sin_respuesta',pregunta:'¿Cuántos empleados activos tiene mi empresa hoy?'}).razon,'pregunta_no_permitida');
  assert.equal(b.aprender({tipo:'baja_confianza',pregunta:'¿Cuánto?'}).razon,'no_redactable');
});
test('the engine behind the brain can be replaced without touching callers',()=>{
  const custom={id:'otro',version:'9',entender:p=>({pregunta:p,normalizada:p,intencion:'consulta',terminos:['x'],reglaDeEmpresa:false}),
    responder:()=>({status:'insufficient_evidence',answer:'x',sources:[],engine:'otro',generative:false,learning:{passages:0,vocabulary:0},kind:'consulta',confidence:null,nara:{}}),
    aprender:()=>({aceptado:false})};
  try{setBrain(custom);assert.equal(getBrain().id,'otro');}finally{resetBrain();}
  assert.equal(getBrain(),statisticalBrain);
  assert.throws(()=>setBrain({}),/INVALID_NARA_BRAIN/);
  assert.equal(getBrain(),statisticalBrain);
});

/* ---------------- (f) self-knowledge ---------------- */
const NOW=Date.parse('2026-11-16T12:00:00Z');
const INDEX_ROWS=[
  {url:'https://garciloga.com/guias/pedir-vacaciones',title:'Cómo pedir vacaciones · Garciloga',last_checked_at:'2026-11-15T10:00:00Z'},
  {url:'https://garciloga.com/guias/mis-documentos',title:'Cómo consultar mis documentos · Garciloga',last_checked_at:'2026-11-14T10:00:00Z'},
  {url:'https://garciloga.com/planes',title:'Planes · Garciloga',last_checked_at:'2026-09-01T10:00:00Z'},
  {url:'https://garciloga.com/guias',title:'Guías de uso · Garciloga',last_checked_at:'2026-11-15T10:00:00Z'}
];
test('self-knowledge is computed from the index, not from claims',()=>{
  const index=summarizeIndex(INDEX_ROWS,{now:NOW});
  assert.equal(index.pages,4);assert.equal(index.guidePages,2);assert.equal(index.stalePages,1);
  assert.equal(index.lastCheckedAt,'2026-11-15T10:00:00.000Z');
  assert.deepEqual(index.guideTopics,['Cómo consultar mis documentos','Cómo pedir vacaciones']);
  const sabes=describeKnowledge('sabes',{index,feedback:summarizeFeedback([],{now:NOW})});
  assert.match(sabes.answer,/Tengo 4 páginas públicas de Garciloga indexadas, 2 de ellas guías de uso/);
  assert.match(sabes.answer,/15 de noviembre de 2026/);
  assert.match(sabes.answer,/Cómo pedir vacaciones/);
  assert.match(sabes.answer,/Todavía no tengo suficientes valoraciones/);
  const no=describeKnowledge('no_sabes',{index,feedback:summarizeFeedback([],{now:NOW}),gaps:[{text:'como apago las alertas',times:5}]});
  assert.match(no.answer,/datos de tu cuenta/);assert.match(no.answer,/1 de mis 4 páginas lleva más de 30 días/);
  assert.doesNotMatch(no.answer,/como apago las alertas/);
});
test('hit rate needs enough votes and only counts the last 90 days',()=>{
  const few=summarizeFeedback([{vote_day:'2026-11-10',helpful_count:5,not_helpful_count:1}],{now:NOW});
  assert.equal(few.rate,null);
  const enough=summarizeFeedback([{vote_day:'2026-11-10',helpful_count:18,not_helpful_count:4},{vote_day:'2026-01-01',helpful_count:0,not_helpful_count:500}],{now:NOW});
  assert.equal(enough.total,22);assert.ok(enough.total>=MIN_VOTES_FOR_RATE);
  assert.equal(Math.round(enough.rate*100),82);
  assert.match(describeKnowledge('sabes',{index:summarizeIndex(INDEX_ROWS,{now:NOW}),feedback:enough}).answer,/82 % \(18 «Me sirvió» de 22\)/);
});
test('an empty index is admitted honestly and rare phrases are never listed as gaps',()=>{
  assert.match(describeKnowledge('sabes',{index:summarizeIndex([]),feedback:summarizeFeedback([])}).answer,/Todavía no tengo páginas públicas indexadas/);
  assert.deepEqual(summarizeGaps([{question_text:'una vez sola',times_asked:2},{question_text:'tres veces seguidas',times_asked:3}]),[{text:'tres veces seguidas',times:3}]);
  assert.equal(selfKnowledgeIntent('que sabes de prisma'),null);
  assert.equal(selfKnowledgeIntent('que sabes'),'sabes');
});

/* ---------------- (c)(d) learning proposals ---------------- */
test('similar questions are grouped and rare ones stay below the report threshold',()=>{
  const clusters=clusterQuestions([
    {question_text:'como apago las notificaciones',times_asked:4},{question_text:'como apago las notificaciones de garciloga',times_asked:6},
    {question_text:'donde veo mi recibo de nomina',times_asked:3},{question_text:'pregunta rara solo una vez',times_asked:1}]);
  assert.equal(clusters[0].total,10);assert.equal(clusters[0].variants.length,2);
  const guides=proposeGuideCandidates(clusters,guidePages);
  assert.ok(guides.every(g=>g.asked>=MIN_REPORT_COUNT),'minimum repetition threshold');
  assert.ok(!guides.some(g=>g.question.includes('rara')));
});
test('synonym proposals are verified against the engine and never applied automatically',()=>{
  // Self-contained corpus: this test must not depend on the wording of the usage guides.
  const pages=[
    {url:'https://garciloga.com/guias/avisos',title:'Cómo configurar mis avisos · Garciloga',text:'Cómo configurar mis avisos\nEn Ajustes puedes desactivar o activar los avisos que recibes dentro de Garciloga.\nGuarda tus preferencias de avisos para que se apliquen de inmediato en tu cuenta.'},
    {url:'https://garciloga.com/guias/vacaciones',title:'Cómo pedir vacaciones · Garciloga',text:'Cómo pedir vacaciones\nEn Time Off pulsa Solicitar días y elige las fechas de tus vacaciones.\nRecibirás un folio cuando envíes la solicitud de vacaciones.'}];
  for(const [i,w] of ['facturas','mentorias','talleres','retos','planes','soporte','firmas','descargas'].entries())
    pages.push({url:'https://garciloga.com/guias/r'+i,title:'Tema '+w+' · Garciloga',text:'Tema '+w+'\nContenido propio sobre '+w+' que no se relaciona con las preguntas de prueba actuales.\nOtro párrafo distinto sobre '+w+' para completar el texto.'});
  const rows=[{question_text:'como desactivo las alertas',times_asked:5},{question_text:'quiero desactivar mis alertas',times_asked:3}];
  const proposals=proposeSynonyms(clusterQuestions(rows),pages);
  const alertas=proposals.find(p=>p.term==='alertas');
  assert.ok(alertas,'expected a proposal for «alertas»');
  assert.match(alertas.source,/\/guias\/avisos$/);
  // The proposal makes the question answerable — but only when passed explicitly, never by default.
  assert.equal(siteAnswerTrained(pages,'¿Cómo desactivo las alertas?').status,'insufficient_evidence');
  const withProposal=siteAnswerTrained(pages,'¿Cómo desactivo las alertas?',{synonyms:{alertas:alertas.equivalents}});
  assert.equal(withProposal.status,'grounded_excerpt');
  assert.match(withProposal.sources[0].url,/\/guias\/avisos$/);
});
test('approved learned language is empty and bounded by default (owner approves before production)',()=>{
  for(const [term,alternatives] of LEARNED_SYNONYMS){
    assert.match(term,/^[a-z]{3,}$/);assert.ok(alternatives.length>=1&&alternatives.length<=MAX_ALTERNATIVES);
  }
  for(const [url,weight] of Object.entries(LEARNED_SOURCE_WEIGHTS)){
    assert.match(url,/^https:\/\/garciloga\.com/);assert.ok(weight>=WEIGHT_MIN&&weight<=WEIGHT_MAX);
  }
  assert.deepEqual(searchTerms('¿Cómo apago las alertas?'),searchTerms('¿Cómo apago las alertas?',{}));
  assert.ok(searchTerms('alertas',{synonyms:{alertas:['avisos']}}).includes('aviso'));
});
test('source weights come from anonymous votes, are bounded and need enough votes',()=>{
  assert.equal(weightFromVotes(2,1),1);
  assert.ok(weightFromVotes(5,30)<1&&weightFromVotes(5,30)>=WEIGHT_MIN);
  assert.ok(weightFromVotes(30,5)>1&&weightFromVotes(30,5)<=WEIGHT_MAX);
  assert.equal(weightFromVotes(0,100000),WEIGHT_MIN);assert.ok(weightFromVotes(100000,0)<=WEIGHT_MAX);
  const w=proposeSourceWeights([
    {source_url:'https://garciloga.com/guias/pedir-vacaciones',vote_day:'2026-11-10',helpful_count:4,not_helpful_count:26},
    {source_url:'none',vote_day:'2026-11-10',helpful_count:0,not_helpful_count:99},
    {source_url:'https://garciloga.com/guias/mis-documentos',vote_day:'2025-01-01',helpful_count:0,not_helpful_count:99}],{now:NOW});
  assert.deepEqual(w.map(x=>x.url),['https://garciloga.com/guias/pedir-vacaciones']);
  assert.ok(w[0].weight<1&&w[0].enoughVotes);
});
test('source weights change ranking but only inside the bounded range',()=>{
  const model=trainSiteCorpus(guidePages);
  const url='https://garciloga.com/guias/pedir-vacaciones';
  const normal=querySiteCorpus(model,'¿Cómo pido vacaciones?',3).find(r=>r.url===url).score;
  const down=querySiteCorpus(model,'¿Cómo pido vacaciones?',3,{sourceWeights:{[url]:0.8}}).find(r=>r.url===url).score;
  const clamped=querySiteCorpus(model,'¿Cómo pido vacaciones?',3,{sourceWeights:{[url]:0.01}}).find(r=>r.url===url).score;
  assert.ok(down<normal);assert.equal(clamped,down,'weights below 0.8 are clamped');
});
test('the owner report is anonymous, reproducible and says nothing is applied',()=>{
  const clusters=clusterQuestions([{question_text:'como desactivo las alertas',times_asked:5}]);
  const synonyms=proposeSynonyms(clusters,guidePages);
  const report=buildReport({clusters,synonyms,guides:proposeGuideCandidates(clusters,guidePages),weights:[],
    meta:{generatedAt:'2026-11-16T00:00:00.000Z',pages:guidePages.length,pagesSource:'test',questionRows:1,minCount:3}});
  assert.match(report.markdown,/Nada de esto está publicado/);
  assert.match(report.markdown,/## 1\. Preguntas frecuentes sin respuesta/);
  assert.match(report.markdown,/## 2\. Sinónimos sugeridos/);
  assert.match(report.markdown,/## 3\. Fuentes con mala calificación/);
  assert.doesNotMatch(report.markdown,/user_id|organization_id|@[a-z]+\./i);
  assert.equal(report.proposal.version,'2026-11-16');
});

/* ---------------- migration (a)(g) ---------------- */
test('the migration stores no user, tenant or raw question and enforces retention',()=>{
  const sql=read('supabase/migrations/20261116120000_nara_own_brain_memory.sql');
  // Comments and COMMENT ON strings document the absence of user/tenant data; only real DDL is checked.
  const code=sql.replace(/--.*$/gm,'').replace(/COMMENT ON [\s\S]*?;/g,'');
  assert.doesNotMatch(code,/\b(user_id|organization_id|tenant|email|profile_id|account_id|ip_address)\b/i);
  assert.match(code,/question_text ~ '\^\[a-z\]\+\( \[a-z\]\+\)\{2,\}\$'/);
  assert.match(code,/ALTER TABLE public\.nara_question_memory ENABLE ROW LEVEL SECURITY/);
  assert.match(code,/ALTER TABLE public\.nara_source_votes ENABLE ROW LEVEL SECURITY/);
  assert.match(code,/REVOKE ALL ON TABLE public\.nara_question_memory FROM PUBLIC, anon, authenticated/);
  assert.match(code,/REVOKE ALL ON TABLE public\.nara_source_votes FROM PUBLIC, anon, authenticated/);
  assert.match(code,/first_seen_on <= \(\(now\(\) AT TIME ZONE 'utc'\)::date - 90\)/);
  assert.match(code,/vote_day <= \(\(now\(\) AT TIME ZONE 'utc'\)::date - 90\)/);
  assert.match(code,/>= 20000/,'bounded table');
  assert.match(code,/GRANT EXECUTE ON FUNCTION public\.nara_record_unanswered\(text, text\) TO service_role/);
  assert.doesNotMatch(code,/\bGRANT\b[^;]*\bTO\s+(anon|authenticated|PUBLIC)\b/i);
  assert.match(read('supabase/rollbacks/20261116120000_nara_own_brain_memory.down.sql'),/DROP TABLE IF EXISTS public\.nara_question_memory/);
});

/* ---------------- principle: Garciloga-only, no outside provider ---------------- */
test('Nara\'s brain modules import no outside AI provider and make no network calls',()=>{
  const files=['lib/nara/brain.ts','lib/nara/identity.ts','lib/nara/self-knowledge.mjs','lib/nara/question-memory.mjs','lib/nara/learning.mjs',
    'lib/nara/learned-lexicon.mjs','lib/nara/memory-store.ts','app/api/nara/conocimiento/route.ts','app/api/nara/conocimiento/feedback/route.ts','scripts/nara-aprender.mjs'];
  const ALLOWED_PACKAGES=new Set(['server-only','@supabase/supabase-js','node:fs/promises','node:path']);
  for(const file of files){
    const source=read(file);
    const code=source.replace(/\/\*[\s\S]*?\*\//g,'').replace(/^\s*\/\/.*$/gm,'');
    for(const match of code.matchAll(/(?:import|from)\s+(?:type\s+)?(?:[\w*{}\s,]+\s+from\s+)?['"]([^'"]+)['"]/g)){
      const spec=match[1];
      if(spec.startsWith('.'))continue;
      assert.ok(ALLOWED_PACKAGES.has(spec),`${file} imports «${spec}»`);
    }
    assert.doesNotMatch(code,/\bfetch\s*\(|XMLHttpRequest|new WebSocket|axios|openai\.com|anthropic\.com|generativelanguage|googleapis|api\.groq|huggingface/i,`${file} reaches outside Garciloga`);
  }
});
test('learned data never reaches the outside: no export or webhook in the learning script',()=>{
  const script=read('scripts/nara-aprender.mjs');
  assert.doesNotMatch(script,/https?:\/\/(?!garciloga\.com)/);
  assert.match(script,/NARA_PRODUCTION_SUPABASE_REF/);
  assert.match(script,/\.cache\/nara-learning/);
  assert.match(read('package.json'),/"nara:aprender":\s*"node --experimental-strip-types scripts\/nara-aprender\.mjs"/);
  assert.match(read('.gitignore'),/\.cache\/nara-learning/);
});
