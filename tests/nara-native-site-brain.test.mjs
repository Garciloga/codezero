import test from 'node:test';
import assert from 'node:assert/strict';
import {siteUrl,parseSitemap,extractPage,extractInternalLinks,rankPages,siteAnswer}
  from '../lib/nara/site-brain.mjs';
import {crawlSite,reconcileSnapshot,readSiteResource}
  from '../lib/nara/site-crawler.mjs';

const fixture=(content)=>`<!doctype html><html><head><title>Prisma | Garciloga</title>
 <script>INTERNAL_SECRET=never_index_this</script></head><body>
 <nav>Mensajes de empleados</nav><main><h1>Garciloga Prisma</h1>
 <p>Garciloga Prisma permite crear escenarios de decisiones para aprendizaje profesional.</p>
 <p>La plataforma relaciona habilidades, resultados y evidencias de práctica para equipos.</p>
 <p>${content}</p><a href="/planes">Planes</a>
 <a href="https://evil.example/secret">Otro sitio</a>
 </main><footer>Privado</footer></body></html>`;

test('allowlist accepts only Garciloga public pages and strips tracking',()=>{
  assert.equal(siteUrl('https://www.garciloga.com/planes?utm_source=x#x'),'https://garciloga.com/planes');
  assert.equal(siteUrl('/api/support'),null);
  assert.equal(siteUrl('/admin/finanzas'),null);
  assert.equal(siteUrl('/business/123/people'),null);
  assert.equal(siteUrl('https://evil.example.com/pricing'),null);
  assert.equal(siteUrl('http://garciloga.com/pricing'),null);
  assert.equal(siteUrl('javascript:alert(1)'),null);
  // Encoded or duplicated path separators may not bypass private-route filtering.
  assert.equal(siteUrl('https://garciloga.com//api/customer-data'),null);
  assert.equal(siteUrl('https://garciloga.com/%61dmin'),null);
  assert.equal(siteUrl('https://garciloga.com/%2fadmin'),null);
  assert.equal(siteUrl('https://garciloga.com/%252fadmin'),null);
  assert.equal(siteUrl('https://garciloga.com/dashboard'),null);
  // Robots-declared private routes may not enter the public knowledge index.
  for(const path of ['/analytics','/learn/course-123','/tutor','/certificate/test',
    '/reset-password']){
    assert.equal(siteUrl('https://garciloga.com'+path),null,path);
  }
  assert.equal(siteUrl('https://garciloga.com/como%20funciona'),'https://garciloga.com/como%20funciona');
});

test('sitemap and links never traverse to third parties or private routes',()=>{
  const sitemap='<urlset><url><loc>https://garciloga.com/faq</loc></url>'+
    '<url><loc>https://external.example/a</loc></url>'+
    '<url><loc>https://garciloga.com/admin</loc></url></urlset>';
  assert.deepEqual(parseSitemap(sitemap),['https://garciloga.com/faq']);
  assert.deepEqual(extractInternalLinks(fixture('Detalles'), 'https://garciloga.com'),
    ['https://garciloga.com/planes']);
});

test('HTML extraction never learns JavaScript, navigation, forms or footers',()=>{
  const item=extractPage(fixture('Prisma ayuda a tomar decisiones en empresas.'),
    'https://garciloga.com/prisma');
  assert.ok(item);
  assert.ok(item.text.includes('escenarios de decisiones'));
  assert.equal(item.text.includes('INTERNAL_SECRET'),false);
  assert.equal(item.text.includes('Mensajes de empleados'),false);
  assert.equal(item.text.includes('Privado'),false);
  assert.equal(item.url,'https://garciloga.com/prisma');
});

test('answer returns a cited excerpt only when source evidence is strong',()=>{
  const page=extractPage(fixture('Prisma ofrece actividades de práctica y habilidades.'),
    'https://garciloga.com/prisma');
  const relevant=siteAnswer([page],'¿Cómo funciona Garciloga Prisma?');
  assert.equal(relevant.status,'grounded_excerpt');
  assert.equal(relevant.sources[0].url,'https://garciloga.com/prisma');
  assert.equal(relevant.generative,false);
  assert.equal(relevant.answer.includes('Garciloga Prisma'),true);
  const unknown=siteAnswer([page],'¿Cuál es el salario de Jacob?');
  assert.equal(unknown.status,'insufficient_evidence');
  assert.deepEqual(unknown.sources,[]);
  assert.deepEqual(rankPages([page],'',3),[]);
});

test('crawler stays on site, records failures, and preserves changed timestamps',async()=>{
  const fakeFetch=async url=>{
    if(url==='https://garciloga.com/sitemap.xml')
      return new Response('<urlset><loc>https://garciloga.com/prisma</loc></urlset>',{
        headers:{'content-type':'text/xml'}});
    if(url==='https://garciloga.com/prisma')
      return new Response(fixture('Aprender de decisiones en Prisma es parte de Garciloga.'),{
        headers:{'content-type':'text/html'}});
    if(url==='https://garciloga.com/')
      return new Response(fixture('Garciloga tiene aprendizaje y desarrollo profesional.'),{
        headers:{'content-type':'text/html'}});
    return new Response('Not Found',{status:404,headers:{'content-type':'text/html'}});
  };
  const scan=await crawlSite({fetcher:fakeFetch,maxPages:3,followLinks:false});
  assert.equal(scan.indexed,2);
  assert.equal(scan.failures.length,0);
  const first=reconcileSnapshot(null,scan,'2026-11-12T10:00:00.000Z');
  const second=reconcileSnapshot(first,scan,'2026-11-13T10:00:00.000Z');
  assert.equal(first.pages[0].changedAt,second.pages[0].changedAt);
  assert.equal(second.pages[0].checkedAt,'2026-11-13T10:00:00.000Z');
});

test('redirect to a non-Garciloga domain is rejected',async()=>{
  const fetcher=async()=>new Response(null,{status:302,headers:{
    location:'https://external.example/private','content-type':'text/html'}});
  await assert.rejects(()=>readSiteResource('https://garciloga.com/faq',{fetcher}),
    /SOURCE_OUTSIDE_GARCILOGA/);
});

test('strict discovery refuses wrong-domain or fake sitemaps',async()=>{
  const {discoverSitePages}=await import('../lib/nara/site-crawler.mjs');
  const fetcher=async()=>new Response('<urlset><loc>https://evil.example.com/admin</loc></urlset>',{
    headers:{'content-type':'text/xml'}
  });
  await assert.rejects(()=>discoverSitePages({fetcher,strict:true}),/SITEMAP_UNAVAILABLE/);
});

test('crawler reports unindexable public pages instead of claiming they were learned',async()=>{
  const fetcher=async url=>{
    if(url==='https://garciloga.com/planes')
      return new Response('<html><body><div>No hay texto principal</div></body></html>',{
        headers:{'content-type':'text/html'}
      });
    return new Response('Not found',{status:404,headers:{'content-type':'text/html'}});
  };
  const scan=await crawlSite({fetcher,seedUrls:['https://garciloga.com/planes'],followLinks:false,maxPages:1});
  assert.equal(scan.indexed,0);
  assert.equal(scan.skipped.length,1);
  assert.equal(scan.skipped[0].url,'https://garciloga.com/planes');
  assert.equal(reconcileSnapshot(null,scan).complete,false);
});

test('a formerly public page redirected to login is never attributed to its original URL',async()=>{
  const fetcher=async url=>{
    if(url==='https://garciloga.com/planes')return new Response(null,{status:302,
      headers:{location:'/login'}});
    throw Error('FORBIDDEN_FETCH');
  };
  const scan=await crawlSite({fetcher,seedUrls:['https://garciloga.com/planes'],
    followLinks:false,maxPages:1});
  assert.equal(scan.indexed,0);
  assert.deepEqual(scan.skipped,[{url:'https://garciloga.com/planes',reason:'NON_PUBLIC_DOCUMENT'}]);
  assert.equal(scan.failures.length,0);
});
test('a public page redirected to another public page is not indexed under an old URL',async()=>{
  const fetcher=async url=>{
    if(url==='https://garciloga.com/planes')return new Response(null,{status:308,headers:{
      location:'/pricing'
    }});
    if(url==='https://garciloga.com/pricing')return new Response(fixture('Precios revisados'),{
      headers:{'content-type':'text/html'}});
    return new Response('Not found',{status:404,headers:{'content-type':'text/html'}});
  };
  const scan=await crawlSite({fetcher,seedUrls:['https://garciloga.com/planes'],
    followLinks:false,maxPages:1});
  assert.equal(scan.indexed,0);
  assert.deepEqual(scan.skipped,[{url:'https://garciloga.com/planes',reason:'PUBLIC_SOURCE_REDIRECTED'}]);
});
test('404 and noindex retire old source while temporary server errors preserve evidence TTL',async()=>{
  const urls=['https://garciloga.com/removed','https://garciloga.com/private','https://garciloga.com/temporary'];
  const fetcher=async url=>{
    if(url.endsWith('/removed'))return new Response('Gone',{status:410,headers:{'content-type':'text/html'}});
    if(url.endsWith('/private'))return new Response(fixture('Noindex'),{
      headers:{'content-type':'text/html','x-robots-tag':'noindex, nofollow'}});
    return new Response('Unavailable',{status:503,headers:{'content-type':'text/html'}});
  };
  const scan=await crawlSite({fetcher,seedUrls:urls,followLinks:false,maxPages:3});
  assert.equal(scan.indexed,0);
  assert.deepEqual(scan.skipped.map(row=>row.reason).sort(),['NON_PUBLIC_DOCUMENT','SOURCE_GONE']);
  assert.equal(scan.failures.length,1);
  assert.equal(scan.failures[0].url,urls[2]);
});

test('sitemap index supports only trusted, bounded child XML manifests',async()=>{
  const {discoverSitePages}=await import('../lib/nara/site-crawler.mjs');
  const fakeFetch=async url=>{
    if(url==='https://garciloga.com/sitemap.xml')
      return new Response('<sitemapindex><sitemap><loc>https://garciloga.com/sitemap-0.xml</loc></sitemap>'+
        '<sitemap><loc>https://garciloga.com/sitemap-1.xml</loc></sitemap></sitemapindex>',{
        headers:{'content-type':'application/xml'}});
    if(url==='https://garciloga.com/sitemap-0.xml')
      return new Response('<urlset><url><loc>https://garciloga.com/prisma</loc></url></urlset>',{
        headers:{'content-type':'text/xml'}});
    if(url==='https://garciloga.com/sitemap-1.xml')
      return new Response('<urlset><url><loc>https://garciloga.com/planes</loc></url></urlset>',{
        headers:{'content-type':'application/xml'}});
    throw Error('UNEXPECTED_SITEMAP_FETCH');
  };
  const found=await discoverSitePages({fetcher:fakeFetch,strict:true});
  assert.deepEqual(found,['https://garciloga.com','https://garciloga.com/planes',
    'https://garciloga.com/prisma']);
});
test('sitemap index cannot fetch off-domain, dynamic or private XML URLs',async()=>{
  const {discoverSitePages}=await import('../lib/nara/site-crawler.mjs');
  for(const child of [
    'https://external.example.com/sitemap.xml',
    'https://garciloga.com/api/secret.xml',
    'https://garciloga.com/sitemap-0.xml?token=x'
  ]){
    const fetcher=async()=>new Response(
      '<sitemapindex><sitemap><loc>'+child+'</loc></sitemap></sitemapindex>',
      {headers:{'content-type':'application/xml'}});
    await assert.rejects(()=>discoverSitePages({fetcher,strict:true}),
      /SITEMAP_UNAVAILABLE/);
  }
});

test('homepage bootstrap discovers public links without claiming complete sitemap coverage',async()=>{
  const visited=[];
  const fetcher=async url=>{
    visited.push(url);
    if(url==='https://garciloga.com/')
      return new Response(fixture('Información general de Garciloga para empresas.'),{
        headers:{'content-type':'text/html'}});
    if(url==='https://garciloga.com/planes')
      return new Response(fixture('Planes para organizaciones y personas.'),{
        headers:{'content-type':'text/html'}});
    throw Error('UNEXPECTED_SOURCE');
  };
  const scan=await crawlSite({fetcher,seedUrls:['https://garciloga.com'],
    followLinks:true,maxPages:5});
  assert.equal(scan.indexed,2);
  assert.equal(scan.failures.length,0);
  assert.deepEqual(visited,['https://garciloga.com/','https://garciloga.com/planes']);
  assert.equal(scan.source,'https://garciloga.com');
});
test('homepage bootstrap never traverses private or third-party links',async()=>{
  const html='<!doctype html><html><head><title>Garciloga</title></head>'+
    '<body><main><p>Garciloga publica sus productos, programas y planes para personas y empresas.</p>'+
    '<p>El aprendizaje público permite conocer opciones, actividades y servicios de la plataforma.</p>'+
    '<a href="/api/secrets">Prohibido</a><a href="/login">Login</a>'+
    '<a href="https://external.example/secret">Otro sitio</a></main></body></html>';
  const seen=[];
  const fetcher=async url=>{
    seen.push(url);
    if(url==='https://garciloga.com/')
      return new Response(html,{headers:{'content-type':'text/html'}});
    throw Error('MUST_NOT_FETCH_PRIVATE');
  };
  const scan=await crawlSite({fetcher,seedUrls:['https://garciloga.com'],
    followLinks:true,maxPages:5});
  assert.deepEqual(seen,['https://garciloga.com/']);
  assert.equal(scan.indexed,1);
});

test('Next.js streamed HTML indexes the substantive public main instead of the skeleton',()=>{
  const skeleton='<main class="wrap public-loading" aria-busy="true">'+
    '<div class="public-loading-block public-loading-title"></div></main>';
  const real='<main class="wrap gds-page"><h1>Garciloga Prisma</h1>'+
    '<p>Garciloga Prisma permite crear escenarios de decisiones y practicar habilidades profesionales.</p>'+
    '<p>Las organizaciones pueden explorar rutas de aprendizaje con actividades públicas y módulos configurables.</p></main>';
  const html='<!doctype html><html><head><title>Prisma · Garciloga</title></head>'+
    '<body>'+skeleton+'<script>window.leak="SECRET_NOT_PUBLIC";</script>'+
    '<div hidden id="S:1">'+real+'</div>'+
    '<script>window.ReactFlight="private_hydration";</script></body></html>';
  const parsed=extractPage(html,'https://garciloga.com/prisma');
  assert.ok(parsed);
  assert.match(parsed.text,/escenarios de decisiones/);
  assert.ok(!parsed.text.includes('SECRET_NOT_PUBLIC'));
  assert.ok(!parsed.text.includes('private_hydration'));
  assert.ok(!parsed.text.includes('public-loading'));
});
test('Next.js skeleton-only HTML is not considered learned knowledge',()=>{
  const html='<!doctype html><html><head><title>Garciloga</title></head>'+
    '<body><main aria-busy="true" class="public-loading">'+
    '<p>Loading, please wait for the real content to finish rendering.</p></main></body></html>';
  assert.equal(extractPage(html,'https://garciloga.com/'),null);
});


test('public pages without a main element fall back to semantic article content',()=>{
  const html='<!doctype html><html><head><title>Cómo funciona · Garciloga</title></head><body>'+
    '<header><nav>Entrar · Mi cuenta</nav></header>'+
    '<article><h1>Cómo funciona Garciloga</h1>'+
    '<p>Garciloga organiza el aprendizaje profesional mediante rutas por puesto, competencias y escenarios de decisión.</p>'+
    '<p>Las personas practican alternativas y revisan consecuencias simuladas para reunir evidencia de aprendizaje.</p>'+
    '<p>Las empresas consultan avances de sus equipos conforme a sus roles y permisos autorizados.</p></article>'+
    '<footer>Información privada de navegación</footer><script>SECRET_RUNTIME_VALUE</script>'+
    '</body></html>';
  const page=extractPage(html,'https://garciloga.com/como-funciona');
  assert.ok(page);
  assert.match(page.text,/rutas por puesto/);
  assert.doesNotMatch(page.text,/Entrar|Información privada|SECRET_RUNTIME_VALUE/);
});

test('public pages without main or article use visible body content, never global chrome',()=>{
  const html='<!doctype html><html><head><title>Programas · Garciloga</title></head><body>'+
    '<header><h2>Entrar a Garciloga</h2></header><nav>Inicio · Cuenta · Ayuda</nav>'+
    '<div class="public-copy"><h1>Programas de Garciloga</h1>'+
    '<p>Los programas de Garciloga desarrollan competencias profesionales mediante práctica guiada y escenarios laborales.</p>'+
    '<p>Cada ruta conecta funciones, habilidades, actividades, decisiones y evidencias para mejorar el aprendizaje.</p>'+
    '<p>Los equipos pueden revisar el progreso individual y colectivo según los permisos establecidos.</p></div>'+
    '<footer>Pie de página y enlaces legales</footer></body></html>';
  const page=extractPage(html,'https://garciloga.com/programas');
  assert.ok(page);
  assert.match(page.text,/competencias profesionales/);
  assert.doesNotMatch(page.text,/Entrar a Garciloga|Inicio · Cuenta|Pie de página/);
});

test('only real hidden attributes remove content; class names and aria-hidden="false" stay public',()=>{
  const page=body=>'<!doctype html><html><head><title>Planes · Garciloga</title></head><body><main>'+body+
    '<p>Garciloga reúne formación por puesto, decisiones simuladas, evidencia de habilidades y analítica de equipos en una suite modular.</p></main></body></html>';
  const visible=extractPage(page(
    '<div class="overflow-hidden card"><p>El plan Starter incluye diagnóstico inicial gratuito.</p></div>'+
    '<p aria-hidden="false">Mentoría profesional disponible cada semana.</p>'+
    '<p data-state="hidden">Soporte prioritario para organizaciones.</p>'),'https://garciloga.com/planes');
  assert.match(visible.text,/plan Starter incluye diagnóstico/);
  assert.match(visible.text,/Mentoría profesional disponible/);
  assert.match(visible.text,/Soporte prioritario/);
  const concealed=extractPage(page(
    '<p>Precio <span aria-hidden="true">DECORATIVO</span> publicado.</p>'+
    '<div hidden>BORRADOR-OCULTO</div><p HIDDEN="">OTRO-OCULTO</p>'+
    "<span class='x' aria-hidden='TRUE'>ICONO</span>"),'https://garciloga.com/planes');
  for(const secret of ['DECORATIVO','BORRADOR-OCULTO','OTRO-OCULTO','ICONO'])
    assert.equal(concealed.text.includes(secret),false,secret);
  assert.match(concealed.text,/Precio\s+publicado/);
});

test('a blank <title> falls back to a storable title instead of an empty string',()=>{
  const html='<!doctype html><html><head><title>  <b></b> </title></head><body><main>'+
    '<p>Garciloga reúne formación por puesto, decisiones simuladas, evidencia de habilidades y analítica de equipos en una suite modular.</p></main></body></html>';
  assert.equal(extractPage(html,'https://garciloga.com/planes').title,'Garciloga');
});

test('a dynamically rendered public page (Cache-Control: private, no-store) is still indexed',async()=>{
  const fetcher=async()=>new Response(fixture('Página pública dinámica.'),{headers:{
    'content-type':'text/html; charset=utf-8',
    'cache-control':'private, no-cache, no-store, max-age=0, must-revalidate'}});
  const scan=await crawlSite({fetcher,seedUrls:['https://garciloga.com/about'],followLinks:false,maxPages:1});
  assert.equal(scan.indexed,1);
  assert.deepEqual(scan.skipped,[]);
  assert.deepEqual(scan.failures,[]);
});

test('a <header> inside <main> is page content: its heading, intro and update date are kept',()=>{
  const html='<!doctype html><html><head><title>Términos de uso · Garciloga</title></head><body>'+
    '<header><nav>Entrar · Mi cuenta</nav><p>BARRA-GLOBAL</p></header>'+
    '<main><header><p>LEGAL</p><h1>Términos de uso</h1><p>Última actualización: 2026-11-05.</p></header>'+
    '<section><p>Garciloga reúne formación por puesto, decisiones simuladas, evidencia de habilidades y analítica de equipos en una suite modular.</p></section>'+
    '</main></body></html>';
  const page=extractPage(html,'https://garciloga.com/terms');
  assert.match(page.text,/Términos de uso/);
  assert.match(page.text,/Última actualización: 2026-11-05/);
  assert.doesNotMatch(page.text,/BARRA-GLOBAL|Mi cuenta/);
});
