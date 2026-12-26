import test from 'node:test';
import assert from 'node:assert/strict';
import {siteAnswerTrained,lexicalTokens,preferredPublicSource} from '../lib/nara/site-retrieval-v2.mjs';
import {evaluateSiteQuestions} from '../lib/nara/site-evaluation.mjs';

const B='https://garciloga.com';
const pages=[
 {url:B+'/planes',title:'Planes · Garciloga',text:'Planes\nTres formas de empezar\nPara personas\nFree · $0\nStarter · $249\nPro · $699\nComparar y contratar los planes disponibles para cada organización.'},
 {url:B+'/pricing',title:'Precios · Garciloga',text:'Compara los planes y sus límites en MXN antes de confirmar el pago de tu suscripción.\nProgramación esencial\n$ 149 MXN / persona / mes'},
 {url:B+'/programas/customer_success',title:'Customer Success · formación profesional',text:'Conectar adopción, valor, salud de cuentas y retención sin prometer resultados no demostrados.'},
 {url:B+'/programas/project_manager',title:'Project Manager · formación profesional',text:'Planear alcance, cronograma, riesgos y rescate de iniciativas en riesgo.'},
 {url:B+'/refunds',title:'Cancelaciones y reembolsos',text:'Puedes gestionar la cancelación desde Perfil → Administrar suscripción, mediante el portal de facturación.'},
 {url:B+'/privacy',title:'Aviso de privacidad',text:'El aviso describe el tratamiento de datos personales conforme a la política vigente de privacidad y protección.'},
 {url:B+'/about',title:'Sobre Garciloga',text:'Garciloga es una suite modular que conecta formación por puesto, decisiones y analítica de equipos para empresas.'}
];

test('list items such as plan prices are retrievable and cited verbatim',()=>{
  const a=siteAnswerTrained(pages,'¿Cuánto cuesta el plan Starter?');
  assert.equal(a.status,'grounded_excerpt');
  assert.equal(a.sources[0].url,B+'/planes');
  assert.match(a.answer,/Starter · \$249/);
});
test('URL slug identifies position programs',()=>{
  const a=siteAnswerTrained(pages,'¿Qué incluye el programa de Project Manager?');
  assert.equal(a.sources[0].url,B+'/programas/project_manager');
});
test('verb and noun forms relate through the light stemmer',()=>{
  assert.equal(lexicalTokens('cancelo')[0],lexicalTokens('cancelación')[0]);
  const a=siteAnswerTrained(pages,'¿Cómo cancelo mi suscripción?');
  assert.equal(a.sources[0].url,B+'/refunds');
});
test('unsupported topics and unknown terms abstain instead of matching generic words',()=>{
  for(const q of ['¿Cuál es el salario de cada empleado de mi empresa?','¿Cómo se prepara una paella valenciana?','¿Garciloga integra con Quantumflux?'])
    assert.equal(siteAnswerTrained(pages,q).status,'insufficient_evidence',q);
});
test('identity question variant is answered from the homepage only when it exists',()=>{
  assert.equal(siteAnswerTrained(pages,'¿Qué es Garciloga y para quién es?').status,'insufficient_evidence');
  const home=[{url:B,title:'Garciloga',text:'Suite modular de talento y aprendizaje para personas y organizaciones que desarrollan habilidades.'}];
  assert.equal(siteAnswerTrained(home,'¿Qué es Garciloga y para quién es?').sources[0].url,B);
});
test('evaluator separates unreviewed provisional metrics from certified accuracy',()=>{
  const cases=[
   {id:'a',module:'planes',question:'¿Cuánto cuesta el plan Starter?',expectedStatus:'grounded_excerpt',expectedUrl:B+'/planes',expectedAnswerContains:'249',publicOnly:true,reviewed:false},
   {id:'b',module:'fuera',question:'¿Cómo se prepara una paella valenciana?',expectedStatus:'insufficient_evidence',publicOnly:true,reviewed:false}
  ];
  const strict=evaluateSiteQuestions(pages,cases);
  assert.equal(strict.evaluated,0);
  const prov=evaluateSiteQuestions(pages,cases,{includeUnreviewed:true,minimumForScore:2});
  assert.equal(prov.provisional,true);
  assert.equal(prov.accuracyPercent,null);
  assert.equal(prov.metrics.answerAccuracyPercent,100);
  assert.equal(prov.metrics.correctAbstentionPercent,100);
  assert.ok(prov.metrics.latencyMsMedian>=0);
});
import {evidenceConfidence} from '../lib/nara/site-retrieval-v2.mjs';
test('confidence is evidence based, conservative and never high',()=>{
  assert.equal(evidenceConfidence({status:'insufficient_evidence',sources:[]}).level,'none');
  assert.equal(evidenceConfidence({status:'grounded_excerpt',sources:[{score:4}]}).level,'low');
  assert.equal(evidenceConfidence({status:'grounded_excerpt',sources:[{score:99}]}).level,'moderate');
});


test('canonical public section preferences classify topics, not answers',()=>{
  assert.equal(preferredPublicSource('¿Cuántos productos tiene Garciloga?'),B+'/productos');
  assert.equal(preferredPublicSource('¿Qué es Garciloga Academy?'),B+'/productos');
  assert.equal(preferredPublicSource('¿Qué es Skills Intelligence?'),B+'/productos');
  assert.equal(preferredPublicSource('¿Qué incluye Growth Suite?'),B+'/productos');
  assert.equal(preferredPublicSource('¿Qué es Garciloga Prisma?'),B+'/soluciones');
  assert.equal(preferredPublicSource('¿Garciloga Talent es una bolsa de empleo?'),B+'/garciloga-talent');
  assert.equal(preferredPublicSource('¿Cómo funciona Garciloga para aprender?'),B+'/como-funciona');
  assert.equal(preferredPublicSource('¿Qué aprende Product Specialist?'),null);
  assert.equal(preferredPublicSource('¿Qué temperatura hace en Marte?'),null);
});

test('product count answer quotes a public adjacent count and explanation',()=>{
  const sample=[
    {url:B+'/productos',title:'Productos · Garciloga',
      text:'Productos\nSeis productos que funcionan juntos\n'+
        'Empieza con uno y suma los demás cuando tu organización lo necesite. Todos comparten identidad, permisos y datos de cada empresa.'},
    {url:B+'/programas/product_specialist',title:'Product Specialist',
      text:'Producto profesional\nCapacidad del equipo\nNivel 15 Dirección\nPosicionamiento y segmentos de producto con investigación de mercado.'},
    {url:B+'/about',title:'Sobre Garciloga',
      text:'Garciloga reúne formación, productos empresariales y aprendizaje por puesto para organizaciones.'}
  ];
  const answer=siteAnswerTrained(sample,'¿Cuántos productos tiene Garciloga?');
  assert.equal(answer.status,'grounded_excerpt');
  assert.equal(answer.sources[0].url,B+'/productos');
  assert.match(answer.answer,/Seis productos/);
  assert.equal(sample[0].text.includes(answer.answer),true);
  assert.equal(answer.generative,false);
});

test('definition questions use a substantive sentence on the same cited page',()=>{
  const sample=[{url:B+'/diagnostico',title:'Diagnóstico inicial por puesto',
    text:'Diagnóstico inicial Descubre por dónde empezar en tu puesto\n'+
      'Elige un programa y dinos qué tan cómodo te sientes hoy con cada etapa. En dos minutos sabrás dónde conviene reforzar.\n'+
      'Es una autoevaluación orientativa: no califica, no certifica y no desbloquea niveles. Tus respuestas se quedan en este navegador; no las guardamos ni las enviamos.'}];
  const answer=siteAnswerTrained(sample,'¿Qué es el diagnóstico inicial por puesto?');
  assert.equal(answer.status,'grounded_excerpt');
  assert.equal(answer.sources[0].url,B+'/diagnostico');
  assert.match(answer.answer,/Es una autoevaluación orientativa/);
  assert.equal(sample[0].text.includes(answer.answer),true);
});

test('canonical priority never synthesizes answers when matching evidence is absent',()=>{
  const sample=[{url:B+'/productos',title:'Productos',
    text:'Conoce nuestros productos y módulos en una suite para aprender y gestionar equipos profesionales.'}];
  assert.equal(siteAnswerTrained(sample,'¿Cuánto cuesta una mentoría en Marte?').status,
    'insufficient_evidence');
});

test('a short visible page name (first heading) identifies the page that defines it',()=>{
  const site=[
    {url:B+'/buscar-trabajo',title:'Organiza tu búsqueda de trabajo · Garciloga',
      text:'Mis oportunidades\nOrganiza tu búsqueda de trabajo sin perder el siguiente paso con vacantes y postulaciones.\nGuarda vacantes con empresa, enlace, modalidad y notas para comparar ofertas con contexto.'},
    {url:B+'/faq',title:'Preguntas frecuentes',
      text:'¿Garciloga me ayuda a buscar trabajo? La formación es el centro de la plataforma y no promete resultados ni garantiza empleo para ninguna persona.'},
    {url:B+'/planes',title:'Planes',text:'Los planes describen límites de usuarios y suscripciones para organizaciones con diferentes necesidades de formación y analítica.'},
    {url:B+'/terms',title:'Términos',text:'Las condiciones de uso explican obligaciones de las personas usuarias dentro de la plataforma publicada por Garciloga.'}
  ];
  const a=siteAnswerTrained(site,'¿Qué es Mis oportunidades?');
  assert.equal(a.status,'grounded_excerpt');
  assert.equal(a.sources[0].url,B+'/buscar-trabajo');
});
