import test from 'node:test';
import assert from 'node:assert/strict';
import {lexicalTokens,siteAnswerTrained,trainSiteCorpus,querySiteCorpus,searchTerms,preferredPublicSource,evidenceConfidence,NO_PUBLISHED_PRICE} from '../lib/nara/site-retrieval-v2.mjs';
import {evaluateSiteQuestions} from '../lib/nara/site-evaluation.mjs';
import {planDailySiteSync} from '../lib/nara/site-sync-plan.mjs';

const pages=[
 {url:'https://garciloga.com/time-tracking',title:'Control horario',text:'Los horarios de los trabajadores se configuran desde Ajustes de Garciloga.\nLas empresas pueden solicitar tiempo extra siguiendo un proceso de aprobación.'},
 {url:'https://garciloga.com/prisma',title:'Garciloga Prisma',text:'Prisma desarrolla habilidades profesionales mediante escenarios de decisiones y prácticas.\nPermite realizar actividades de desarrollo profesional con resultados y evidencias.'}
];

test('v2 learns only from site content and cites the literal passage',()=>{
 const answer=siteAnswerTrained(pages,'¿Dónde configurar horarios de trabajadores?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.answer,'Los horarios de los trabajadores se configuran desde Ajustes de Garciloga.');
 assert.deepEqual(answer.sources.map(s=>s.url),['https://garciloga.com/time-tracking']);
 assert.equal(answer.generative,false);
 assert.ok(answer.learning.vocabulary>0);
});
test('v2 safely abstains on unsupported or generic questions',()=>{
 assert.equal(siteAnswerTrained(pages,'¿Cuál es el salario de Jacob?').status,'insufficient_evidence');
 assert.equal(siteAnswerTrained(pages,'Garciloga').status,'insufficient_evidence');
 assert.equal(querySiteCorpus(trainSiteCorpus(pages),'',2).length,0);
});
test('v2 excludes external knowledge and avoids creating synthetic answers',()=>{
 const corrupted=[...pages,{url:'https://evil.example.com/harkat',title:'Harkat',text:'Salarios privados secretos y prospectos personales de clientes importantes.'}];
 assert.equal(siteAnswerTrained(corrupted,'¿Salarios privados secretos?').status,'insufficient_evidence');
 assert.equal(lexicalTokens('¿Dónde configuran los horarios?').includes('config'),true);
});
test('v2 trains document frequency on passages rather than entire web pages',()=>{
 const model=trainSiteCorpus(pages);
 assert.ok(model.documents>=2);
 assert.ok(model.df.get('escena')>=1);
 assert.ok(model.averageLength>0);
});
test('daily sync selects exclusively allowed pages and rotates unseen pages',()=>{
 const urls=Array.from({length:17},(_,i)=>`https://garciloga.com/page${i}`);
 const first=planDailySiteSync([...urls,'https://evil.example.com/admin'],[],6,'2026-11-12');
 const second=planDailySiteSync(urls,[],6,'2026-11-13');
 assert.equal(first.length,6);
 assert.equal(second.length,6);
 assert.ok(first.every(u=>u.startsWith('https://garciloga.com/')));
 assert.ok(first.some(u=>!second.includes(u)));
});
test('daily sync prioritizes previously indexed stale pages when full',()=>{
 const urls=['https://garciloga.com/horarios','https://garciloga.com/prisma'];
 const rows=[{url:urls[0],last_checked_at:'2026-11-10T00:00:00Z'},
 {url:urls[1],last_checked_at:'2026-11-01T00:00:00Z'}];
 assert.deepEqual(planDailySiteSync(urls,rows,1,'2026-11-12'),[urls[1]]);
});

test('brand identity question is answered only from a substantive public homepage',()=>{
 const home={url:'https://garciloga.com',
   title:'Suite empresarial de talento y aprendizaje · Garciloga',
   text:'Garciloga reúne formación por puesto, decisiones profesionales y talento dentro de una suite empresarial modular.\n'+
     'La plataforma ofrece herramientas para personas y organizaciones que necesitan desarrollar equipos y aprender con evidencias.'};
 const answer=siteAnswerTrained([...pages,home],'¿Qué es Garciloga?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.deepEqual(answer.sources.map(s=>s.url),['https://garciloga.com']);
 assert.match(answer.answer,/Garciloga reúne formación/);
 assert.equal(answer.generative,false);
 assert.deepEqual(lexicalTokens('¿Qué es Garciloga?'),['garciloga']);
 assert.equal(siteAnswerTrained(pages,'¿Qué es Garciloga?').status,'insufficient_evidence');
});

test('a page title can anchor plan evidence split across public paragraphs',()=>{
 const site=[{
   url:'https://garciloga.com/planes',title:'Planes · Garciloga',
   text:'Las organizaciones administran sus propios accesos y revisan sus condiciones antes de contratar para sus equipos de trabajo.\n'+
    'Los planes pueden incluir límites de usuarios, suscripciones y beneficios según la opción elegida por cada empresa.'
 }];
 const answer=siteAnswerTrained(site,'¿Cuáles son los planes para empresas?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.sources[0].url,'https://garciloga.com/planes');
 assert.ok(site[0].text.includes(answer.answer));
 assert.equal(answer.generative,false);
});

test('single-topic questions prefer a substantive cited explanation over short headings',()=>{
 const site=[
  {url:'https://garciloga.com/overview',title:'Panorama general',
    text:'Mes 2 Casos en Prisma y primeras evidencias profesionales\n'+
      'Prisma se incorpora a la ruta de aprendizaje.'},
  {url:'https://garciloga.com/faq',title:'Preguntas frecuentes',
    text:'¿Cómo se conectan Academia, Prisma y Analytics? Academia desarrolla habilidades por puesto, Prisma practica decisiones simuladas y Analytics presenta indicadores con contexto para los equipos de trabajo.'}
 ];
 // BM25 needs unrelated passages to produce a meaningful IDF estimate.
 const unrelated=[
  {url:'https://garciloga.com/planes',title:'Planes de servicio',
    text:'Los planes empresariales describen los límites de suscripciones y usuarios para configurar organizaciones con distintos beneficios.'},
  {url:'https://garciloga.com/contact',title:'Contacto',
    text:'El formulario de contacto permite solicitar información de productos y recibir atención de acuerdo con el idioma y las necesidades.'},
  {url:'https://garciloga.com/terms',title:'Términos',
    text:'Las condiciones de servicio explican normas de acceso, obligaciones y responsabilidades de los usuarios dentro de la plataforma.'}
 ];
 const answer=siteAnswerTrained([...site,...unrelated],'¿Cómo funciona Prisma?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.sources[0].url,'https://garciloga.com/faq');
 assert.match(answer.answer,/Prisma practica decisiones simuladas/);
});

// --- Answer precision: synonyms, late veto, multi-passage and honest confidence ---
const G='https://garciloga.com';
// Small synthetic corpus shaped like the public pages (wording abridged).
const precision=[
 {url:G+'/planes',title:'Planes · Garciloga',
  text:'Planes\nContrata la suite a la medida de tu organización\n'+
   'Importes en MXN. Revisa el precio final, impuestos y condiciones en el checkout antes de confirmar el pago.\n'+
   'Tres formas de empezar\nPara personas\nFree, Starter y Pro\nFree · $0\nStarter · $249\nPro · $699\nComparar y contratar\n'+
   'Para equipos\nContratación por seats\n'+
   'Starter o Pro por persona con un mínimo de 5 usuarios. Al confirmarse el pago se crea tu organización.'},
 {url:G+'/companies',title:'Empresas · Garciloga',
  text:'Para equipos se contemplan planes Starter o Pro por integrante, con un mínimo de cinco personas. Consulta las condiciones antes de contratar. Una propuesta Enterprise se evalúa de forma individual.'},
 {url:G+'/soluciones',title:'Soluciones · Garciloga',
  text:'Soluciones para cada momento del desarrollo profesional de tu organización y de tus equipos.\n'+
   'Garciloga Prisma\nEntrena el criterio con decisiones y consecuencias simuladas, sin riesgo para clientes reales.\n'+
   'Árboles de decisiones\nEscenarios por puesto con historial, repetición y retroalimentación.'},
 {url:G+'/productos',title:'Productos · Garciloga',
  text:'Productos\nProductos que se conectan según tu acceso\n'+
   'Empieza con uno y suma los demás cuando tu organización lo necesite. Todos comparten identidad, permisos y datos de cada empresa.\n'+
   'Operación de personas Garciloga Workforce\nAsistencia, horarios, ausencias, documentos, acuse y firma simple, incorporación y salida según acceso.\nConocer más\n'+
   'Garciloga Academy\nProgramas por puesto, práctica, evaluaciones, proyectos y certificados.\nConocer más\n'+
   'Garciloga Prisma\nÁrboles de decisiones, simulador de situaciones y evolución por temporadas.\nConocer más\n'+
   'Skills Intelligence\nCompetencias, evidencias, Radar profesional, pasaporte y SkillProof.\nConocer más\n'+
   'Growth Suite\nPlan de 90 días, 1:1, mentoría, campañas, proyectos y reportes de impacto.\nConocer más\n'+
   'Orbit Analytics\nDashboards, mapas de calor, BI, comparativos y reportes mensuales.\nConocer más\n'+
   'Garciloga Talent\nHeadhunting operado por Garciloga, entrevistas, evaluación y shortlists con consentimiento; no es una bolsa de empleo.\nConocer más\n'+
   'Vistas del producto'},
 {url:G+'/programas',title:'Programas profesionales por puesto · Garciloga',
  text:'Programas de formación profesional: la disponibilidad de lecciones y actividades depende del programa, el plan y el estado de publicación.\n'+
   'Encuentra tu programa\nBuscar por puesto o habilidad\nMostrando 4 de 4 programas disponibles .\n'+
   'Programa disponible Customer Success\n15 niveles · 92 lecciones · 2 proyectos\nVer el temario\n'+
   'Programa disponible Onboarding Specialist\n15 niveles · 92 lecciones · 2 proyectos\nVer el temario\n'+
   'Programa disponible Account Manager\n15 niveles · 92 lecciones · 2 proyectos\nVer el temario\n'+
   'Programa disponible Project Manager\n15 niveles · 92 lecciones · 2 proyectos\nVer el temario\n'+
   'Los programas, con sus contenidos reales\n'+
   'Consulta los niveles, lecciones y proyectos del temario de cada puesto. Las actividades disponibles se muestran en tu cuenta según la ruta y el plan.'},
 {url:G,title:'Garciloga',
  text:'Consulta los avances de la suite por estado. En el roadmap añadimos Workforce con Clock In, Time Tracking, Time Off y Documentos, aún sin acceso productivo.'},
 {url:G+'/roadmap',title:'En evolución · Garciloga',
  text:'El siguiente paso de Garciloga\nLa evolución de Garciloga\n'+
   'Asistencia, ausencias y documentos\n'+
   'La operación de personas ya forma parte de Garciloga. Cada módulo conserva sus permisos y condiciones; las ampliaciones futuras se muestran por separado más abajo.\n'+
   'Asistencia y horarios\n'+
   'Registra entradas, salidas y pausas, consulta el historial y organiza turnos según la configuración y los permisos de tu empresa.\n'+
   'Ausencias y vacaciones\n'+
   'Solicita días, consulta saldos y sigue las aprobaciones conforme a las políticas asignadas por tu organización.\n'+
   'Archivero de documentos\n'+
   'Organiza documentos privados por persona y carpeta. Cada persona consulta sus archivos y los publicados para ella; los responsables gestionan su alcance autorizado.\n'+
   'Acuse y firma simple\n'+
   'Solicita lectura o firma simple sobre una versión concreta y conserva su comprobante. Cada titular confirma desde su propia sesión.\n'+
   'Incorporación y salida\n'+
   'Da seguimiento a checklists de onboarding y offboarding, responsables y tareas pendientes. El checklist de salida no cancela por sí solo licencias ni pagos.\n'+
   'Conocer los módulos disponibles'},
 {url:G+'/buscar-trabajo',title:'Organiza tu búsqueda de trabajo · Garciloga',
  text:'Mis oportunidades\nEncuentra y guarda vacantes\n'+
   'Busca por puesto y país en la fuente externa disponible, o registra manualmente una vacante con empresa, enlace, modalidad y notas. No es una búsqueda en todas las bolsas de empleo.'},
 {url:G+'/overview',title:'Panorama · Garciloga',
  text:'Explora la demostración interactiva y la presentación general, conversa con nuestro equipo o solicita información del modo empresarial.'},
 {url:G+'/garciloga-talent',title:'Garciloga Talent · Garciloga',
  text:'Garciloga Talent conecta búsqueda, evaluación y desarrollo de talento para empresas contratantes con criterios y consentimiento.\n'+
   'No operamos una bolsa de empleo. Talent funciona por invitación privada: Garciloga te contacta para un proceso específico.\n'+
   'Talent Search\nBúsqueda especializada y headhunting con criterios acordados.\n'+
   'Talent Success\nOnboarding y seguimiento 30/60/90 con indicadores acordados, sin garantías de retención.'},
 {url:G+'/simulador-prisma',title:'Simulador Prisma · Garciloga',
  text:'Simulador Prisma\nPractica decisiones con el simulador de situaciones y revisa sus consecuencias.'},
 {url:G+'/guias/instalar-app-android',title:'Cómo instalar la app de Android · Garciloga',
  text:'Cómo instalar la app de Android\n'+
   'Desde Chrome para Android, pulsa «Instalar aplicación» o «Añadir a pantalla de inicio» para tener Garciloga en tu teléfono.\n'+
   'Abre Garciloga en Chrome y toca el menú de tres puntos para ver la opción de instalar.'},
 {url:G+'/guias/reglas-de-asistencia-qr-ubicacion-wifi',title:'Cómo configurar QR, ubicación y Wi-Fi para registrar asistencia · Garciloga',
  text:'Cómo configurar QR, ubicación y Wi-Fi para registrar asistencia\n'+
   'Activa Garciloga Presence Shield por sucursal con geocercas, QR temporal y redes autorizadas.\n'+
   'En Configuración de asistencia, en «Garciloga Presence Shield», marca «Requerir GPS + QR para Clock In» en la sucursal y pulsa «Guardar».'}
];
const everyLineIsVerbatim=answer=>answer.answer.split('\n').filter(line=>line!==NO_PUBLISHED_PRICE)
  .every(line=>precision.some(page=>page.text.split('\n').includes(line)));

test('synonym juicio → criterio grounds the Prisma definition on /soluciones',()=>{
 const answer=siteAnswerTrained(precision,'¿Qué es Garciloga Prisma y cómo entrena el juicio?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.sources[0].url,G+'/soluciones');
 assert.match(answer.answer,/Entrena el criterio/);
 assert.ok(everyLineIsVerbatim(answer));
 assert.ok(searchTerms('juicio').includes(lexicalTokens('criterio')[0]),'synonym reaches the index search');
 assert.equal(preferredPublicSource('¿Qué es Garciloga Prisma?'),G+'/soluciones');
 // No "demo → demostración": that would turn a correct abstention into a guess.
 assert.deepEqual(searchTerms('demo'),['demo']);
});

test('synonym trabajo → empleo grounds the Talent definition (tale-06)',()=>{
 const answer=siteAnswerTrained(precision,'¿Garciloga Talent es una bolsa de trabajo?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.sources[0].url,G+'/garciloga-talent');
 assert.match(answer.answer,/No operamos una bolsa de empleo/);
 assert.ok(everyLineIsVerbatim(answer));
 assert.ok(searchTerms('trabajo').includes(lexicalTokens('empleo')[0]),'synonym reaches the index search');
 assert.equal(preferredPublicSource('¿Garciloga Talent es una bolsa de trabajo?'),G+'/garciloga-talent');
 // The twin question asked with "empleo" still passes (one-way synonym only).
 const twin=siteAnswerTrained(precision,'¿Garciloga Talent es una bolsa de empleo?');
 assert.equal(twin.status,'grounded_excerpt');
 assert.equal(twin.sources[0].url,G+'/garciloga-talent');
 assert.match(twin.answer,/No operamos una bolsa de empleo/);
});

test('single-term question answers from the Talent definition, not a short label',()=>{
 const answer=siteAnswerTrained(precision,'¿Qué es Garciloga Talent?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.sources[0].url,G+'/garciloga-talent');
 assert.match(answer.answer,/conecta búsqueda, evaluación y desarrollo/);
 assert.ok(everyLineIsVerbatim(answer));
 assert.equal(preferredPublicSource('¿Qué es Garciloga Talent?'),G+'/garciloga-talent');
});

test('simulator question is routed to /productos despite the standalone simulator page',()=>{
 const answer=siteAnswerTrained(precision,'¿Qué es el simulador de situaciones de Prisma?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.sources[0].url,G+'/productos');
 assert.match(answer.answer,/simulador de situaciones/);
 assert.ok(everyLineIsVerbatim(answer));
 assert.equal(preferredPublicSource('¿Qué es el simulador de situaciones de Prisma?'),G+'/productos');
});

test('price with "individual" returns the 699 excerpt from /planes and keeps "plan"',()=>{
 const answer=siteAnswerTrained(precision,'¿Cuánto cuesta el plan Pro individual y qué incluye?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.sources[0].url,G+'/planes');
 assert.match(answer.answer,/Pro · \$699/);
 assert.match(answer.answer,/Para personas/);
 assert.ok(everyLineIsVerbatim(answer));
 assert.equal(preferredPublicSource('¿Cuánto cuesta el plan Pro?'),G+'/planes');
 assert.notEqual(evidenceConfidence(answer).level,'none');
});

test('list intent returns the program names from the same page, not only the heading',()=>{
 const answer=siteAnswerTrained(precision,'¿Cuáles son los 4 programas de formación por puesto?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.answerMode,'list');
 assert.equal(answer.sources[0].url,G+'/programas');
 for(const name of ['Customer Success','Onboarding Specialist','Account Manager','Project Manager'])
   assert.ok(answer.answer.includes('Programa disponible '+name),name);
 assert.ok(answer.answer.length<=900);
 assert.ok(answer.segments.every(segment=>segment.url===G+'/programas'));
 assert.ok(everyLineIsVerbatim(answer));
 // Repeated boilerplate lines are shown once; the next section is not swallowed.
 assert.equal(answer.answer.split('Ver el temario').length-1,1);
 assert.doesNotMatch(answer.answer,/Consulta los niveles/);
 assert.equal(answer.generative,false);
});

test('Workforce modules question returns one cited block per module from /roadmap',()=>{
 const answer=siteAnswerTrained(precision,'¿Cuáles son los módulos de Asistencia, Ausencias y Documentos?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.answerMode,'multi_entity');
 assert.equal(answer.sources[0].url,G+'/roadmap');
 assert.equal(answer.segments.length,3);
 assert.match(answer.segments[0].text,/Asistencia y horarios[\s\S]*Registra entradas, salidas y pausas/);
 assert.match(answer.segments[1].text,/Ausencias y vacaciones[\s\S]*Solicita días, consulta saldos/);
 assert.match(answer.segments[2].text,/Archivero de documentos[\s\S]*Organiza documentos privados/);
 assert.ok(everyLineIsVerbatim(answer));
 assert.equal(answer.generative,false);
});

test('a single excerpt stays the default when no list or multi-entity intent is detected',()=>{
 const answer=siteAnswerTrained(precision,'¿Prisma tiene árboles de decisiones?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.answerMode,'single');
 assert.equal(answer.segments,undefined);
});

test('price question without a published price returns the fixed notice plus cited context',()=>{
 const answer=siteAnswerTrained(precision,'¿Cuánto cuesta la bolsa de trabajo externa para empresas?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.answerMode,'no_published_price');
 assert.equal(NO_PUBLISHED_PRICE,'No hay un precio publicado para esto en las páginas públicas de Garciloga.');
 assert.ok(answer.answer.startsWith(NO_PUBLISHED_PRICE+'\n'));
 assert.equal(answer.sources[0].url,G+'/buscar-trabajo');
 assert.doesNotMatch(answer.answer,/\$\s?\d/);
 assert.ok(everyLineIsVerbatim(answer));
 assert.equal(evidenceConfidence(answer).level,'low');
 assert.match(evidenceConfidence(answer).basis,/precio/);
});

test('Presence Shield now answers from its published guide',()=>{
 const answer=siteAnswerTrained(precision,'¿Qué es Presence Shield?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.sources[0].url,G+'/guias/reglas-de-asistencia-qr-ubicacion-wifi');
 assert.match(answer.answer,/Activa Garciloga Presence Shield por sucursal/);
 assert.ok(everyLineIsVerbatim(answer));
 // Without the guide, the same question still abstains.
 const withoutGuide=precision.filter(page=>page.url!==G+'/guias/reglas-de-asistencia-qr-ubicacion-wifi');
 assert.equal(siteAnswerTrained(withoutGuide,'¿Qué es Presence Shield?').status,'insufficient_evidence');
});

test('abstention regression: Modo Pocket and demo still abstain',()=>{
 for(const question of ['¿Qué es el Modo Pocket?','¿Cómo solicito una demo?',
   '¿Cuánto cuesta el Modo Pocket?','¿Prisma tiene Modo Pocket?']){
   const answer=siteAnswerTrained(precision,question);
   assert.equal(answer.status,'insufficient_evidence',question);
   assert.deepEqual(answer.sources,[],question);
   assert.equal(evidenceConfidence(answer).level,'none',question);
 }
});

test('late veto: an unknown term blocks unless one passage holds every known term',()=>{
 const model=trainSiteCorpus(precision);
 // 1 unknown of 3 terms: two known terms are not enough corroboration.
 assert.equal(querySiteCorpus(model,'¿Prisma entrena el quantumflux?').length,0);
 // 1 unknown of 4: allowed only because a single passage contains the other three.
 const ranked=querySiteCorpus(model,'¿Prisma entrena el criterio con quantumflux?');
 assert.equal(ranked[0]?.url,G+'/soluciones');
 assert.equal(ranked[0].unknownTerms,1);
 const answer=siteAnswerTrained(precision,'¿Prisma entrena el criterio con quantumflux?');
 assert.equal(evidenceConfidence(answer).level,'low');
});

test('anchor does not block plan-04 when no multi-term passage holds the question-only word',()=>{
 // A distractor that mentions "necesitan" but answers nothing: the rarest term
 // must not veto the passage that states the minimum of 5 users.
 const ayuda={url:G+'/ayuda',title:'Ayuda · Garciloga',
   text:'¿Necesitan ayuda? Escríbenos y te atendemos con gusto.'};
 const answer=siteAnswerTrained([...precision,ayuda],'¿Cuántos usuarios mínimo se necesitan para contratar por seats?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.sources[0].url,G+'/planes');
 assert.match(answer.answer,/5 usuarios/);
 assert.ok(everyLineIsVerbatim(answer));
});

test('Workforce card builds a name+detail compound, so the product question answers from /productos',()=>{
 // The card renders as "Operación de personas Garciloga Workforce" (41 chars):
 // too long for the short-label run, so without "workforce" in namedLabel
 // no passage of /productos contains the term and /companies wins instead.
 const answer=siteAnswerTrained(precision,'¿Qué es Garciloga Workforce?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.sources[0].url,G+'/productos');
 assert.match(answer.answer,/Asistencia, horarios/);
 assert.ok(everyLineIsVerbatim(answer));
});

test('plan-04: body coverage, not title hits, decides the seats minimum',()=>{
 // The billing guide repeats the question terms in its FAQ and carries two
 // of them in its title; its "contra" hit exists only in the title.
 // The canonical answer is the /planes passage with "5 usuarios".
 const guide={url:G+'/guias/facturacion-y-planes',title:'Cómo contratar usuarios y revisar facturación y planes · Garciloga',
  text:'Cómo contratar usuarios y revisar facturación y planes\n'+
   '¿Cuál es el mínimo de usuarios? El mínimo es tu usuario más cuatro seats adicionales: cinco usuarios en total. Cada persona cuenta una vez dentro de la compañía.'};
 const answer=siteAnswerTrained([...precision,guide],'¿Cuántos usuarios mínimo se necesitan para contratar por seats?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.sources[0].url,G+'/planes');
 assert.match(answer.answer,/5 usuarios/);
 assert.ok(everyLineIsVerbatim(answer));
});

test('plan-06: naming the add-on "Programación esencial" lets the no-published-price mode answer from /pricing',()=>{
 const pricing={url:G+'/pricing',title:'Precios · Garciloga',
  text:'Precios\nComplemento técnico actualmente incluido: niveles 1 a 15\n'+
   'Programación esencial (complemento técnico, acceso actual) Nivel 1 15 niveles e integraciones 15 niveles e integraciones\n'+
   'Compara los planes y elige el que se ajuste a tu organización.'};
 const corpus=[...precision,pricing];
 const answer=siteAnswerTrained(corpus,'¿Cuánto cuesta el complemento de Programación esencial?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.answerMode,'no_published_price');
 assert.ok(answer.answer.startsWith(NO_PUBLISHED_PRICE+'\n'));
 assert.equal(answer.sources[0].url,G+'/pricing');
 assert.doesNotMatch(answer.answer,/\$\s?\d/);
 assert.ok(answer.answer.split('\n').filter(line=>line!==NO_PUBLISHED_PRICE)
   .every(line=>corpus.some(page=>page.text.split('\n').includes(line))));
});

test('plan-06: the copy line inside <main> lets the case pass against the real extracted /pricing text',()=>{
 // Real extraction of /pricing (extractPage on the live HTML, hash cf3317080d):
 // 1,829 chars, 0 "esencial" — the comparison table lives in hidden segment
 // S:2 outside <main> and the extractor never sees it. The P0 line is a <p>
 // in the intro (inside <main>), so it IS in the extracted text.
 const extracted='Empieza gratis. Paga cuando quieras avanzar.\n'+
  'Compara los planes y sus límites. Los importes se muestran en MXN; revisa el precio final, impuestos y condiciones antes de confirmar el pago. Consulta los plazos de cancelación aplicables.\n'+
  'Pago mensual o anual\n'+
  'El plan anual sigue vigente. Consulta el importe anual de Starter o Pro en su tarjeta; los límites de uso continúan siendo mensuales. Revisa impuestos y condiciones antes de confirmar.\n'+
  'Consultar Próximamente\nEquipos y empresas\n'+
  'Organigrama, puestos y visibilidad de avance, competencias, fortalezas y áreas de mejora según el alcance de cada persona.\n'+
  'Contrata Starter o Pro por persona, con un mínimo de 5 usuarios: tu cuenta y cuatro seats adicionales. Al confirmarse el pago se crea tu organización. Debes asignar roles y configurar permisos de visibilidad.\n'+
  'Para empresas Contratar por seats Propuesta Enterprise\n'+
  'Solicitudes disponibles Mentoría de puestos y procesos\n'+
  '$ 699 MXN por 45 minutos para trabajar decisiones, procesos y desarrollo en tu puesto. Sesiones sujetas a disponibilidad y confirmación; no se cobra por abrir una solicitud.\n'+
  'Consultar disponibilidad\nElige formación individual o para tu equipo\n'+
  'Revisa los nueve programas por puesto, sus actividades y los límites de cada plan. Descargar Android no tiene costo y no sustituye una suscripción. Las funciones de Próximamente no se incluyen como prestaciones activas.\n'+
  'Comparar programas Descargar Android\nSobre los pagos\n'+
  '¿Qué pasa si cancelo? Consulta el procedimiento y los plazos de cancelación en Cancelaciones y reembolsos . El acceso al periodo ya pagado se respeta conforme a las condiciones aplicables.\n'+
  '¿Hay reembolsos? Consulta las condiciones y los casos que se revisan en Cancelaciones y reembolsos .\n'+
  '¿Dónde puedo revisar un cobro? Consulta el contacto de facturación en Cancelaciones y reembolsos .';
 const line='Programación esencial (complemento técnico, acceso actual): incluido en los 15 niveles.';
 const guide={url:G+'/guias/complemento-tecnico',title:'Qué es el complemento técnico de programación · Garciloga',
  text:'Qué es el complemento técnico de programación\nEl complemento técnico de programación da acceso a los niveles 1 a 15 y a las integraciones.'};
 const question='¿Cuánto cuesta el complemento de Programación esencial?';
 // Without the line: the ranking vetoes (esenci df=0) and the fallback rescues
 // from the guide — the live failure (wrong_source).
 const without={url:G+'/pricing',title:'Precios · Garciloga',text:extracted};
 const rescued=siteAnswerTrained([...precision,without,guide],question);
 assert.equal(rescued.status,'grounded_excerpt');
 assert.equal(rescued.answerMode,'no_published_price');
 assert.equal(rescued.sources[0].url,G+'/guias/complemento-tecnico');
 // With the line: /pricing answers directly in no_published_price mode.
 const withLine={url:G+'/pricing',title:'Precios · Garciloga',text:extracted+'\n'+line};
 const answer=siteAnswerTrained([...precision,withLine,guide],question);
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.answerMode,'no_published_price');
 assert.ok(answer.answer.startsWith(NO_PUBLISHED_PRICE+'\n'));
 assert.equal(answer.sources[0].url,G+'/pricing');
 assert.doesNotMatch(answer.answer,/\$\s?\d/);
 assert.ok(answer.answer.split('\n').filter(l=>l!==NO_PUBLISHED_PRICE)
   .every(l=>withLine.text.split('\n').includes(l)));
});

test('fallback anchor is dropped when its rarest term is absent from the corpus',()=>{
 // "esencial" exists nowhere in this corpus: the ranking vetoes, and the
 // fallback must still rescue the question from the titled guide instead
 // of abstaining. (With /pricing present the ranking answers directly;
 // this test isolates the fallback path.)
 const guide={url:G+'/guias/complemento-tecnico',title:'Qué es el complemento técnico de programación · Garciloga',
  text:'Qué es el complemento técnico de programación\nEl complemento técnico de programación da acceso a los niveles 1 a 15 y a las integraciones.'};
 const answer=siteAnswerTrained([...precision,guide],'¿Cuánto cuesta el complemento de Programación esencial?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.answerMode,'no_published_price');
 assert.equal(answer.sources[0].url,G+'/guias/complemento-tecnico');
});

test('confidence drops when a list question is answered without its elements',()=>{
 const partial={status:'grounded_excerpt',answer:'Encuentra tu programa\nBuscar por puesto o habilidad',
   sources:[{score:20}],asked:{price:false,list:true,listCount:9}};
 assert.equal(evidenceConfidence(partial).level,'low');
 assert.match(evidenceConfidence(partial).basis,/lista/);
 const priceless={status:'grounded_excerpt',answer:'Texto descriptivo sin importes.',
   sources:[{score:20}],asked:{price:true,list:false,listCount:null}};
 assert.equal(evidenceConfidence(priceless).level,'low');
});

test('evaluation checks completeness for lists and prices',()=>{
 const base={module:'calidad',publicOnly:true,reviewed:true,expectedStatus:'grounded_excerpt'};
 const report=evaluateSiteQuestions(precision,[
  {...base,id:'list-ok',question:'¿Cuáles son los 4 programas de formación por puesto?',expectedUrl:G+'/programas',
    expectedAnswerContainsAll:['Customer Success','Onboarding Specialist','Account Manager','Project Manager']},
  {...base,id:'list-missing',question:'¿Cuáles son los 4 programas de formación por puesto?',expectedUrl:G+'/programas',
    expectedAnswerContainsAll:['Customer Success','Tech Support']},
  {...base,id:'price-ok',question:'¿Cuánto cuesta el plan Pro individual y qué incluye?',expectedUrl:G+'/planes',expectedAnswerContains:'699'},
  {...base,id:'no-price-ok',question:'¿Cuánto cuesta la bolsa de trabajo externa para empresas?',expectedUrl:G+'/buscar-trabajo',
    expectedAnswerContains:'No hay un precio publicado',expectedNoPublishedPrice:true},
  {...base,id:'price-missing',question:'¿Cuánto cuesta la bolsa de trabajo externa para empresas?',expectedUrl:G+'/buscar-trabajo'}
 ],{minimumForScore:1});
 assert.equal(report.correct,3);
 assert.equal(report.incomplete,2);
 assert.deepEqual(report.failures.map(f=>[f.id,f.reason]),[['list-missing','incomplete'],['price-missing','incomplete']]);
});

test('evaluation distinguishes a removed expected string (wrong_passage) from an abstention (missed)',()=>{
 const base={module:'calidad',publicOnly:true,reviewed:true,expectedStatus:'grounded_excerpt'};
 const report=evaluateSiteQuestions(precision,[
  {...base,id:'removed-string',question:'¿Qué es Garciloga Workforce?',expectedUrl:G+'/productos',
    expectedAnswerContains:'seis productos'},
  {...base,id:'abstains',question:'¿Garciloga calcula la nómina automáticamente?',expectedUrl:G+'/roadmap',
    expectedAnswerContains:'Sin solicitudes reales ni cálculo automático de nómina'}
 ],{minimumForScore:1});
 assert.equal(report.correct,0);
 assert.deepEqual(report.failures.map(f=>[f.id,f.reason]),[['removed-string','wrong_passage'],['abstains','missed']]);
});

test('how-to questions return the published procedure from /descargas, step by step',()=>{
 const descargas={url:G+'/descargas',title:'Descarga Garciloga · Garciloga',
  text:'Descarga Garciloga\n'+
   'Tienes dos opciones: instalar Garciloga como aplicación web o descargar una APK beta nativa para probarla y enviarnos comentarios.\n'+
   'Prueba el APK Android de Garciloga\n'+
   'Versión beta (compilación de prueba) destinada a instalación manual, distinta de la aplicación publicada por los canales habituales.\n'+
   'Cómo instalar y actualizar\n'+
   'Desde Chrome para Android, pulsa «Instalar Garciloga desde el navegador» y acepta la instalación si aparece la solicitud.\n'+
   'Si Chrome no ofrece el aviso, abre su menú ⋮ y selecciona «Instalar aplicación» o «Añadir a pantalla de inicio».\n'+
   'Centro de ayuda'};
 const site=[...precision,descargas];
 assert.equal(preferredPublicSource('¿Cómo se instala la app de Android?'),G+'/descargas');
 const answer=siteAnswerTrained(site,'¿Cómo se instala la app de Android?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.answerMode,'steps');
 assert.equal(answer.sources[0].url,G+'/descargas');
 assert.ok(answer.answer.startsWith('Cómo instalar y actualizar\nDesde Chrome para Android'));
 assert.match(answer.answer,/Instalar Garciloga desde el navegador[\s\S]*Instalar aplicación/);
 assert.doesNotMatch(answer.answer,/Centro de ayuda/);
 assert.ok(answer.answer.split('\n').every(line=>descargas.text.split('\n').includes(line)));
 // "¿Cómo funciona…?" is an explanation, never a procedure.
 assert.notEqual(siteAnswerTrained(site,'¿Cómo funciona Prisma?').answerMode,'steps');
});

test('program questions answer with the page lead, not a navigation label',()=>{
 const program={url:G+'/programas/project_manager',title:'Project Manager · formación profesional',
  text:'Temario consultable · Proyectos Project Manager\n'+
   'Planear alcance, cronograma, riesgos y rescate de iniciativas en riesgo.\n'+
   'Explora las decisiones y herramientas del puesto. El acceso a actividades depende de tu plan y del estado del programa.\n'+
   'Explorar Project Manager Planes y límites'};
 for(const question of ['¿Qué incluye el programa de Project Manager?','¿De qué trata el programa de Project Manager?']){
   const answer=siteAnswerTrained([...precision,program],question);
   assert.equal(answer.sources[0].url,G+'/programas/project_manager',question);
   assert.equal(answer.answer,'Temario consultable · Proyectos Project Manager\nPlanear alcance, cronograma, riesgos y rescate de iniciativas en riesgo.',question);
 }
});

test('Talent guarantee question answers from /garciloga-talent, not the guide that quotes the question',()=>{
 // The empresas guide FAQ repeats the question verbatim ("¿Garciloga Talent
 // garantiza contrataciones? No. ..."), so without routing it outranks the
 // canonical page (27.245 vs 22.725 in simulation on the real corpus).
 const talent={url:G+'/garciloga-talent',title:'Garciloga Talent · Garciloga',
  text:precision.find(p=>p.url===G+'/garciloga-talent').text+'\n'+
   'Las recomendaciones son revisadas por personas. Garciloga Talent no garantiza contrataciones ni retención y trata los datos de candidatos con consentimiento.'};
 const guide={url:G+'/guias/garciloga-talent-empresas',title:'Qué es Garciloga Talent para empresas · Garciloga',
  text:'GUÍA DE USO Qué es Garciloga Talent para empresas\nTodas las guías Búsqueda especializada, evaluaciones y talento conectados con la formación por puesto.\nPreguntas frecuentes\n¿Qué es Garciloga Talent? Es una oferta de búsqueda especializada, assessment, scorecards e inteligencia de talento conectados con la formación por puesto.\n¿Cómo contrato Garciloga Talent para mi empresa? En la página de Garciloga Talent pulsa «Solicitar Talent empresarial» o revisa los «Planes de Talent». También puedes hablar con el equipo de Garciloga Talent.\n¿Qué es HeadHunting On Demand? Además de Talent empresarial recurrente, puedes contratar HeadHunting por éxito o evaluaciones por uso con consentimiento individual.\n¿Garciloga Talent garantiza contrataciones? No. Garciloga Talent no garantiza contrataciones ni retención; las recomendaciones son revisadas por personas y se evalúa con criterios visibles.\nCómo empezar\nAbre la página de Garciloga Talent.\nPulsa «Solicitar Talent empresarial» o consulta los planes.\nHabla con el equipo de Garciloga Talent para definir el alcance.'};
 const corpus=precision.map(p=>p.url===G+'/garciloga-talent'?talent:p).concat(guide);
 const answer=siteAnswerTrained(corpus,'¿Garciloga Talent garantiza contrataciones?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.sources[0].url,G+'/garciloga-talent');
 assert.match(answer.answer,/no garantiza/);
 assert.ok(answer.answer.split('\n').every(line=>corpus.some(page=>page.text.split('\n').includes(line))));
 assert.equal(preferredPublicSource('¿Garciloga Talent garantiza contrataciones?'),G+'/garciloga-talent');
});

test('support contact question answers from /contact, not the guide that quotes the question',()=>{
 // The contactar-soporte guide FAQ repeats the question verbatim and adds
 // title/slug/head plus procedural bonuses (33.630 vs 20.264 in simulation).
 const contact={url:G+'/contact',title:'Contacto · Garciloga',
  text:'CONTACTO Contacta a Garciloga\nNuestro equipo puede atenderte por correo, WhatsApp Business o mediante un ticket de soporte.\nInicio\nCorreo electrónico\nsoporte@garciloga.com\nEnviar correo\nWhatsApp Business\nEscríbenos por WhatsApp para consultas sobre Garciloga.\nAbrir WhatsApp\nTicket de soporte\nReporta incidencias o solicita ayuda y consulta el seguimiento de tu caso.\nCrear ticket\nSíguenos en redes sociales\nConoce nuestros contenidos, novedades y recursos de desarrollo profesional.\nPara crear y consultar tickets necesitas iniciar sesión en Garciloga. Incluye el apartado afectado, tu versión de la app y los pasos para reproducir el problema; evita enviar contraseñas o datos de pago.'};
 const guide={url:G+'/guias/contactar-soporte',title:'Cómo contactar a soporte · Garciloga',
  text:'GUÍA DE USO Cómo contactar a soporte\nTodas las guías Qué hacer cuando Nara no encuentra la respuesta.\nPreguntas frecuentes\n¿Cómo contacto a soporte? Abre Soporte desde el menú inferior o el Centro de ayuda y crea un ticket describiendo el problema.\n¿Cómo hablo con una persona o necesito hablar con alguien? Crea un ticket en Soporte. Para políticas de tu empresa (saldos, aprobadores, horarios) contacta a Recursos Humanos de tu empresa.\n¿Cómo abro o levanto un ticket? Abre Soporte y crea un ticket describiendo el problema.\n¿Dónde veo el estado de mi ticket? En «Mis tickets», dentro del Centro de ayuda o desde tu Perfil.\nOpciones\nAbre Soporte desde el menú inferior o el Centro de ayuda y crea un ticket describiendo el problema.\nPara dudas sobre políticas de tu empresa (saldos de vacaciones, aprobadores, horarios), contacta a Recursos Humanos de tu empresa: Garciloga no define esas reglas.'};
 const help={url:G+'/help',title:'Centro de ayuda · Garciloga',
  text:'¿Cómo contacto a soporte? Usa el Centro de ayuda de Garciloga y los canales que muestra. Si necesitas atención sobre tu cuenta, abre un ticket; puede requerir iniciar sesión. Para privacidad utiliza el contacto publicado y evita compartir credenciales.'};
 const corpus=[...precision,contact,guide,help];
 const answer=siteAnswerTrained(corpus,'¿Cómo contacto a soporte?');
 assert.equal(answer.status,'grounded_excerpt');
 assert.equal(answer.sources[0].url,G+'/contact');
 assert.match(answer.answer,/correo, WhatsApp Business/);
 assert.ok(answer.answer.split('\n').every(line=>corpus.some(page=>page.text.split('\n').includes(line))));
 assert.equal(preferredPublicSource('¿Cómo contacto a soporte?'),G+'/contact');
});
