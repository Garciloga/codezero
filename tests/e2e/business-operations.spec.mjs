// Garciloga Business Operations · E2E con usuarios reales de QA. Crea datos: sólo contra Supabase QA con cuentas
// sintéticas (scripts/qa/business-ops-sessions.mjs). Sin sesiones, los flujos autenticados se omiten (NOT RUN).
import {test,expect} from '@playwright/test';
import {env,ready,as,card,row,choose,add,setDate,day,submit,fits,LEAD_NAME,MEMBER_NAME} from '../helpers/business-e2e.mjs';
const {org:ORG,foreign:FOREIGN}=env;
const MODULES=['','/handoff','/processes','/knowledge','/onboarding','/coverage','/pulse'];
const url=(path='',org=ORG)=>`/business/operations/${org}${path}`;
const PDF={name:'evidencia.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF')};

test.describe('límites anónimos',()=>{
 for(const m of MODULES)test(`sin sesión ${m||'/'} redirige a login`,async({page})=>{
  await page.goto(url(m));await expect(page).toHaveURL(/\/login/);
 });
 test('APIs sin sesión no revelan datos',async({request,baseURL})=>{
  for(const p of ['reports?module=handoff','knowledge?q=x','files?path=x'])expect((await request.get(`/api/business/operations/${ORG}/${p}`,{maxRedirects:0})).status()).toBe(404);
  expect((await request.post(`/api/business/operations/${ORG}/files`,{multipart:{target:'comment'}})).status()).toBe(403);
  expect((await request.post('/api/nara/empresa',{data:{organizationId:ORG,question:'vacaciones'}})).status()).toBe(403);
  expect((await request.post('/api/nara/empresa',{headers:{origin:baseURL},data:{organizationId:ORG,question:'vacaciones'}})).status()).toBe(401);
 });
});

test.describe('usuarios reales (QA)',()=>{
 test.skip(!ready,'NOT RUN: faltan las sesiones sintéticas de QA');
 let lead,member,foreign,stamp;
 test.beforeAll(async({browser},info)=>{
  lead=await as(browser,info,env.lead);member=await as(browser,info,env.member);foreign=await as(browser,info,env.foreignLead);
  stamp=info.project.name+' '+Date.now().toString(36);
 });
 test.afterAll(async()=>{for(const p of [lead,member,foreign])await p?.context().close();});
 const notForeign=async(path)=>{const r=await foreign.goto(path);expect(r.status()).toBe(404);};

 test('navegación local y vistas sin desbordamiento horizontal',async()=>{
  for(const page of [lead,member])for(const m of MODULES){
   const r=await page.goto(url(m));expect(r.status()).toBe(200);
   await expect(page.getByRole('navigation',{name:'Navegación de Business Operations'})).toBeVisible();
   await fits(page);
  }
 });
 test('aislamiento: la empresa A y la B no se ven entre sí',async()=>{
  for(const m of MODULES){
   expect((await lead.goto(url(m,FOREIGN))).status()).toBe(404);
   await notForeign(url(m));
  }
  for(const p of ['reports?module=operations','knowledge?q=manual'])expect((await foreign.request.get(`/api/business/operations/${ORG}/${p}`)).status()).toBe(404);
 });

 test('Handoff: crear, enviar, devolver, corregir, recibir y cerrar',async()=>{
  const title='Entrega '+stamp;
  await member.goto(url('/handoff'));
  const form=card(member,'Nueva transferencia');
  await form.getByLabel('Título').fill(title);await form.getByLabel('Responsable entrante').selectOption({label:LEAD_NAME});
  await form.getByLabel('Historial relevante').fill('Cliente con renovación en curso');await setDate(form,'Fecha límite',day(3));
  await form.getByRole('button',{name:'Crear'}).click();
  await expect(member.getByRole('heading',{level:1,name:title})).toBeVisible();
  const detail=new URL(member.url()).pathname;
  const check=member.locator('section[aria-labelledby="k-checklist"]');
  await check.getByLabel('Elemento').fill('Accesos CRM');await submit(member,check.getByRole('button',{name:'Agregar'}));
  await expect(member.getByText('Accesos CRM')).toBeVisible();
  await submit(member,member.getByRole('button',{name:'Enviar',exact:true}));
  await notForeign(detail);
  await lead.goto(url());await expect(card(lead,'Notificaciones').getByRole('link',{name:new RegExp(title)}).first()).toBeVisible();
  await lead.goto(detail);
  const incomplete=lead.locator('form').filter({has:lead.getByRole('button',{name:'Marcar incompleta'})});
  await incomplete.getByLabel('Motivo').fill('Falta el contrato');await submit(lead,incomplete.getByRole('button'));
  await member.goto(detail);await expect(member.getByText('Falta el contrato')).toBeVisible();
  const history=member.locator('section[aria-labelledby="k-history"]');
  await history.getByLabel('Elemento').fill('Contrato firmado');await submit(member,history.getByRole('button',{name:'Agregar'}));
  await submit(member,member.getByRole('button',{name:'Enviar',exact:true}));
  await lead.goto(detail);await submit(lead,lead.getByRole('button',{name:'Confirmar recepción'}));
  await submit(lead,lead.getByRole('button',{name:'Cerrar',exact:true}),'CHECKLIST_PENDING');
  await submit(lead,lead.locator('section[aria-labelledby="k-checklist"]').getByRole('button',{name:'Marcar'}));
  await submit(lead,lead.getByRole('button',{name:'Cerrar',exact:true}));
  await expect(lead.locator('section[aria-labelledby="file"]').getByText('Cerrada',{exact:true})).toBeVisible();await fits(lead);
 });

 test('Operations: plantilla, dependencias, aprobación, avisos y cancelación',async()=>{
  await lead.goto(url('/processes'));
  const tpl=card(lead,'Plantilla reutilizable');
  await tpl.getByLabel('Nombre').fill('Alta '+stamp);await tpl.locator('textarea[name=steps]').fill('Recibir documentos | normal | 0\nValidar fiscal | high | 2 | sí | 1');
  await submit(lead,tpl.getByRole('button',{name:'Guardar'}));
  const start=card(lead,'Iniciar proceso desde plantilla');
  await choose(lead,start,'Plantilla',new RegExp('Alta '+stamp));await start.getByLabel('Nombre del proceso').fill('Proceso '+stamp);
  await start.getByRole('button',{name:'Iniciar'}).click();
  await expect(lead.getByRole('heading',{level:1,name:'Proceso '+stamp})).toBeVisible();
  const detail=new URL(lead.url()).pathname,tasks=()=>card(lead,'Tareas y subtareas');
  // Agregar una tarea sin tocar «Dependencias» no crea ninguna dependencia (antes tomaba la primera tarea).
  const addForm=card(lead,'Agregar tarea o subtarea');
  await addForm.getByLabel('Título').fill('Independiente');await addForm.getByLabel('Responsable').selectOption({label:MEMBER_NAME});await submit(lead,addForm.getByRole('button',{name:'Crear'}));
  await expect(row(tasks(),'Independiente')).not.toContainText('Depende de');
  await addForm.getByLabel('Título').fill('Con dos previas');await add(lead,addForm,'Dependencias','Recibir documentos');await add(lead,addForm,'Dependencias','Validar fiscal');
  await submit(lead,addForm.getByRole('button',{name:'Crear'}));
  await expect(row(tasks(),'Con dos previas')).toContainText('Depende de: Recibir documentos, Validar fiscal');
  // Reasignar dos tareas a la persona.
  for(const name of ['Recibir documentos','Validar fiscal']){
   const li=lead.getByRole('listitem').filter({has:lead.getByRole('link',{name,exact:true})}).first();
   await li.getByText('Reasignar',{exact:true}).click();await li.getByLabel('Nuevo responsable').selectOption({label:MEMBER_NAME});await submit(lead,li.getByRole('button',{name:'Guardar'}));
  }
  await notForeign(detail);
  // El aviso abre la tarea dentro de su proceso (antes daba 404).
  await member.goto(url());
  await card(member,'Notificaciones').getByRole('link',{name:/Validar fiscal/}).first().click();
  await expect(member).toHaveURL(new RegExp(detail));await expect(member.getByRole('heading',{level:1,name:'Proceso '+stamp})).toBeVisible();
  const mine=name=>member.getByRole('listitem').filter({has:member.getByRole('link',{name,exact:true})}).first();
  await expect(mine('Validar fiscal').getByRole('button',{name:'Solicitar aprobación'})).toHaveCount(0);
  await submit(member,mine('Recibir documentos').getByRole('button',{name:'Completar / aprobar'}));
  await submit(member,mine('Validar fiscal').getByRole('button',{name:'Solicitar aprobación'}));
  await expect(mine('Validar fiscal').getByRole('button',{name:'Completar / aprobar'})).toHaveCount(0);
  await expect(member.getByText('Cancelar proceso')).toHaveCount(0);
  await lead.goto(url('/processes'));
  await submit(lead,row(card(lead,'Aprobaciones pendientes'),'Validar fiscal').getByRole('button',{name:'Completar / aprobar'}));
  await lead.goto(detail);await expect(lead.getByText('aprobada por '+LEAD_NAME)).toBeVisible();await fits(lead);
  await submit(lead,lead.locator('section[aria-labelledby="cancel"]').getByRole('button'));
  await expect(card(lead,'Agregar tarea o subtarea')).toHaveCount(0);
 });

 test('Operations: una tarea vencida avisa una sola vez',async()=>{
  const title='Vencida '+stamp;
  await lead.goto(url('/processes'));
  const form=card(lead,'Nueva tarea');
  await form.getByLabel('Título').fill(title);await form.getByLabel('Responsable').selectOption({label:MEMBER_NAME});await setDate(form,'Fecha límite',day(-2));await submit(lead,form.getByRole('button',{name:'Crear'}));
  await lead.goto(url());
  for(let i=0;i<2;i++){await submit(lead,lead.getByRole('button',{name:'Revisar plazos y escalar vencidas'}));await lead.goto(url());}
  await member.goto(url());await expect(member.getByRole('button',{name:'Revisar plazos y escalar vencidas'})).toHaveCount(0);
  const notes=card(member,'Notificaciones').getByRole('link',{name:'Tarea vencida: '+title});await expect(notes).toHaveCount(1);
  await notes.click();await expect(member.getByRole('link',{name:title,exact:true})).toBeVisible();
  await member.goto(url());const item=row(card(member,'Notificaciones'),'Tarea vencida: '+title);await submit(member,item.getByRole('button',{name:'Marcar como leída'}));
  await expect(card(member,'Notificaciones').getByRole('link',{name:'Tarea vencida: '+title})).toHaveCount(0);
 });

 let article='';
 test('Knowledge: borrador, revisión, publicación, relaciones múltiples y visibilidad',async()=>{
  const create=async(page,title,body,visibility)=>{
   await page.goto(url('/knowledge'));const form=card(page,'Nuevo documento');
   await form.getByLabel('Título').fill(title);await form.getByLabel('Contenido').fill(body);if(visibility)await choose(page,form,'Visibilidad',visibility);
   await form.getByRole('button',{name:'Crear'}).click();await expect(page.getByRole('heading',{level:1,name:title})).toBeVisible();return new URL(page.url()).pathname;
  };
  const key=stamp.replace(/\W/g,'');
  article=await create(member,'Política de reembolsos '+key,`Los reembolsos ${key} se autorizan en un máximo de cinco días hábiles.\n\nEl comprobante se adjunta en el expediente.`);
  const second=await create(member,'Guía de facturas '+key,'Cómo registrar facturas '+key+' en el sistema contable de la empresa.');
  const secret=await create(lead,'Plan de sucesión '+key,'La sucesión '+key+' del área se revisa cada trimestre con la dirección.','Sólo líderes');
  await expect(member.getByRole('button',{name:'Aprobar y publicar'})).toHaveCount(0);
  for(const path of [article,second]){await member.goto(path);await submit(member,member.getByRole('button',{name:'Enviar a revisión'}));await lead.goto(path);await submit(lead,lead.getByRole('button',{name:'Aprobar y publicar'}));}
  // Dos relaciones se conservan al volver a guardar (antes quedaba una o ninguna).
  await lead.goto(article);
  const edit=()=>card(lead,'Editar (genera nueva versión)');
  await add(lead,edit(),'Documentos relacionados','Guía de facturas '+key);await add(lead,edit(),'Documentos relacionados','Plan de sucesión '+key);
  await submit(lead,edit().getByRole('button',{name:'Guardar'}));
  await edit().getByLabel('Departamento').fill('Finanzas');await submit(lead,edit().getByRole('button',{name:'Guardar'}));
  await expect(card(lead,'Documentos relacionados y procesos vinculados').getByRole('listitem')).toHaveCount(2);
  // El líder autor no publica su propio texto; y un documento sólo para líderes no existe para la persona.
  await lead.goto(secret);await submit(lead,lead.getByRole('button',{name:'Enviar a revisión'}));await expect(lead.getByRole('button',{name:'Aprobar y publicar'})).toHaveCount(0);
  expect((await member.goto(secret)).status()).toBe(404);await notForeign(article);
  await member.goto(url('/knowledge?q=reembolsos+'+key));await expect(card(member,'Biblioteca').getByRole('link',{name:'Política de reembolsos '+key})).toBeVisible();await fits(member);
  // Mismo adaptador que usa Nara, con la sesión de cada persona.
  const ask=async(page,q,org=ORG)=>{const r=await page.request.get(`/api/business/operations/${org}/knowledge?q=${encodeURIComponent(q)}`);return {status:r.status(),results:r.ok()?(await r.json()).results:[]};};
  const hit=await ask(member,`¿Cuál es la politica de reembolsos ${key}?`);expect(hit.results[0].title).toBe('Política de reembolsos '+key);expect(hit.results[0].excerpt).toContain('cinco días hábiles');
  expect((await ask(member,'plan de sucesion '+key)).results.some(r=>r.title.startsWith('Plan de sucesión'))).toBe(false);
  expect((await ask(member,'¿Cuál es el marcador del partido de futbol?')).results).toEqual([]);
  expect((await ask(foreign,'politica de reembolsos '+key,FOREIGN)).results).toEqual([]);
 });
 test('Nara de empresa: extracto con fuente, abstención y aislamiento',async({baseURL})=>{
  test.skip(!env.files,'NOT RUN: el límite de preguntas necesita la clave de servidor de QA');
  await member.goto(url('/knowledge'));
  const nara=card(member,'Pregúntale a Nara sobre tu empresa');
  await nara.getByLabel('Tu pregunta').fill('¿Cuál es la política de reembolsos '+stamp.replace(/\W/g,'')+'?');await nara.getByRole('button',{name:'Preguntar'}).click();
  await expect(nara.getByRole('link').first()).toHaveAttribute('href',article);
  await nara.getByLabel('Tu pregunta').fill('¿Quién ganó el partido de futbol?');await nara.getByRole('button',{name:'Preguntar'}).click();
  await expect(nara.getByText(/No encontré evidencia suficiente/)).toBeVisible();
  expect((await foreign.request.post('/api/nara/empresa',{headers:{origin:baseURL},data:{organizationId:ORG,question:'reembolsos'}})).status()).toBe(404);
 });
 test('Nara de empresa: otra empresa recibe 404 aunque tenga sesión',async({baseURL})=>{
  expect((await foreign.request.post('/api/nara/empresa',{headers:{origin:baseURL},data:{organizationId:ORG,question:'reembolsos'}})).status()).toBe(404);
 });

 test('Onboarding: plantilla con hitos, tareas por persona y confirmación única en ambos lados',async()=>{
  await lead.goto(url('/onboarding'));
  const tpl=card(lead,'Plantilla por puesto');
  await tpl.getByLabel('Nombre').fill('Soporte '+stamp);
  await tpl.locator('textarea[name=tasks]').fill('Cuenta de correo | day1 | manager | tool\nPrimera uno a uno | d30 | manager | task | | d30-first-one-on-one\nLeer manual | d30 | employee\nCierre | d90 | manager');
  await submit(lead,tpl.getByRole('button',{name:'Guardar'}));
  const start=card(lead,'Iniciar incorporación');
  await start.locator('select[name=employee_id]').selectOption({label:MEMBER_NAME});await choose(lead,start,'Plantilla por puesto',new RegExp('Soporte '+stamp));await setDate(start,'Fecha de inicio',day(0));
  await start.locator('select[name=manager_id]').selectOption({label:LEAD_NAME});await start.getByRole('button',{name:'Iniciar'}).click();
  await expect(lead.getByRole('heading',{level:1,name:/Incorporación/})).toBeVisible();const detail=new URL(lead.url()).pathname;
  const task=(page,name)=>page.getByRole('listitem').filter({has:page.locator('strong',{hasText:name})}).first();
  await member.goto(detail);await expect(task(member,'Primera uno a uno').getByRole('button',{name:'Completar'})).toHaveCount(0);await expect(member.getByText('Enlazar con un hito 30/60/90')).toHaveCount(0);
  await expect(task(member,'Primera uno a uno')).toContainText('pendiente de confirmar por su líder');
  await submit(member,task(member,'Leer manual').getByRole('button',{name:'Completar'}));
  await notForeign(detail);
  await lead.goto(detail);await expect(lead.getByRole('button',{name:'Confirmar integración'})).toBeDisabled();
  await submit(lead,task(lead,'Primera uno a uno').getByRole('button',{name:'Completar'}));
  await expect(task(lead,'Primera uno a uno')).toContainText('confirmado por '+LEAD_NAME);
  await member.goto(detail);await expect(task(member,'Primera uno a uno')).toContainText('confirmado por '+LEAD_NAME);
  // Enlazar una tarea existente desde la pantalla.
  await task(lead,'Cierre').getByText('Enlazar con un hito 30/60/90').click();await choose(lead,task(lead,'Cierre'),'Hito 30/60/90','Revisión de los 90 días');await submit(lead,task(lead,'Cierre').getByRole('button',{name:'Guardar'}));
  for(const name of ['Cuenta de correo','Cierre']){await submit(lead,task(lead,name).getByRole('button',{name:'Completar'}));}
  await fits(lead);
  // Se deshacen los hitos para que cada dispositivo empiece igual.
  for(const name of ['Primera uno a uno','Cierre']){await submit(lead,task(lead,name).getByRole('button',{name:'✓ '+LEAD_NAME}));await expect(task(lead,name)).toContainText('pendiente');await submit(lead,task(lead,name).getByRole('button',{name:'Completar'}));}
  for(const name of ['Primera uno a uno','Cierre']){await submit(lead,task(lead,name).getByRole('button',{name:'✓ '+LEAD_NAME}));}
  await submit(lead,lead.locator('section[aria-labelledby="confirm"]').getByRole('button',{name:'Cancelar'}));
 });

 test('Coverage: varios suplentes se conservan al editar, ausencias y eliminación',async()=>{
  const name='Tesorería '+stamp;
  await lead.goto(url('/coverage'));
  const form=card(lead,'Mapear puesto crítico');
  await form.getByLabel('Puesto crítico').fill(name);await choose(lead,form,'Criticidad','Alta');
  await add(lead,form,'Suplentes designados',MEMBER_NAME);await add(lead,form,'Suplentes designados',LEAD_NAME);
  await submit(lead,form.getByRole('button',{name:'Guardar'}));
  const tr=()=>lead.getByRole('row').filter({hasText:name});await expect(tr()).toContainText(MEMBER_NAME+', '+LEAD_NAME);
  await tr().getByRole('link',{name:'Editar'}).click();
  const edit=card(lead,'Editar puesto crítico');await edit.getByLabel('Departamento').fill('Finanzas');await submit(lead,edit.getByRole('button',{name:'Guardar'}));
  await expect(tr()).toContainText('Finanzas');await expect(tr()).toContainText(MEMBER_NAME+', '+LEAD_NAME);
  await submit(lead,lead.getByRole('button',{name:'Registrar alertas de continuidad'}));
  await member.goto(url('/coverage'));await expect(card(member,'Mapear puesto crítico')).toHaveCount(0);await expect(member.getByRole('button',{name:'Eliminar '+name})).toHaveCount(0);
  const absences=card(member,'Ausencias registradas');
  await setDate(absences,'Desde',day(20));await setDate(absences,'Hasta',day(21));await submit(member,absences.getByRole('button',{name:'Registrar ausencia'}));
  await lead.goto(url('/coverage'));await submit(lead,row(card(lead,'Ausencias registradas'),MEMBER_NAME).getByRole('button',{name:'Eliminar'}));
  await fits(lead);await submit(lead,lead.getByRole('button',{name:'Eliminar '+name}));await expect(tr()).toHaveCount(0);
 });

 test('Team Pulse: corte histórico para líderes y sin acceso para la persona',async()=>{
  await lead.goto(url('/pulse'));await expect(lead.getByRole('row').filter({hasText:MEMBER_NAME})).toBeVisible();
  await submit(lead,lead.getByRole('button',{name:'Registrar corte de hoy'}));
  await expect(card(lead,'Comparativos históricos').getByRole('row').nth(1)).toBeVisible();await expect(card(lead,'Umbrales')).toHaveCount(0);
  await member.goto(url('/pulse'));await expect(member.getByText(/No tienes permiso/)).toBeVisible();await expect(member.getByRole('button',{name:'Registrar corte de hoy'})).toHaveCount(0);
 });

 test('Reportes CSV: los cuatro módulos, sólo para líderes',async()=>{
  for(const module of ['handoff','operations','onboarding','coverage']){
   const path=`/api/business/operations/${ORG}/reports?module=${module}`,r=await lead.request.get(path);
   expect(r.status()).toBe(200);expect(r.headers()['content-type']).toContain('text/csv');expect(r.headers()['cache-control']).toContain('no-store');expect(r.headers()['content-disposition']).toContain('attachment');
   expect((await r.text()).split('\r\n')[0]).toContain('id,');
   expect((await member.request.get(path)).status()).toBe(404);expect((await foreign.request.get(path)).status()).toBe(404);
  }
  await lead.goto(url('/processes'));const [file]=await Promise.all([lead.waitForEvent('download'),lead.getByRole('link',{name:'Descargar reporte CSV'}).click()]);expect(file.suggestedFilename()).toMatch(/^business-ops-operations-.*\.csv$/);
 });

 test('Comentarios y rechazo de archivos no admitidos',async({baseURL})=>{
  await member.goto(article);const comments=member.locator('section[aria-labelledby^="comments-"]');
  await comments.locator('textarea[name=body]').fill('Comentario '+stamp);await submit(member,comments.getByRole('button',{name:'Guardar'}));await expect(comments.getByText('Comentario '+stamp)).toBeVisible();
  const post=(page,file)=>page.request.post(`/api/business/operations/${ORG}/files`,{headers:{origin:baseURL},maxRedirects:0,multipart:{target:'comment',resource_type:'article',resource_id:article.split('/').pop(),back:article,label:'Archivo',file}});
  const bad=await post(member,{name:'falso.pdf',mimeType:'application/pdf',buffer:Buffer.from('<script>alert(1)</script>')});expect(bad.status()).toBe(303);expect(bad.headers().location).toContain('error=UNSUPPORTED_FILE');
  expect((await post(foreign,PDF)).status()).toBe(404);
 });
 test('Archivos: subir, descargar y aislar',async()=>{
  test.skip(!env.files,'NOT RUN: subir y descargar necesita la clave de servidor de QA');
  await member.goto(article);const comments=member.locator('section[aria-labelledby^="comments-"]');
  await comments.getByText('Adjuntar archivo',{exact:false}).first().click();
  const upload=comments.locator('form[enctype="multipart/form-data"]');await upload.getByRole('textbox').fill('Evidencia '+stamp);await upload.locator('input[type=file]').setInputFiles(PDF);await submit(member,upload.getByRole('button',{name:'Subir'}));
  const href=await comments.getByRole('link',{name:/evidencia\.pdf/}).last().getAttribute('href');
  const r=await lead.request.get(href);expect(r.status()).toBe(200);expect((await r.body()).subarray(0,5).toString()).toBe('%PDF-');
  expect((await foreign.request.get(href,{maxRedirects:0})).status()).toBe(404);
 });

 test('textos nuevos en inglés',async({baseURL})=>{
  const cookies=JSON.parse(await (await import('node:fs/promises')).readFile(env.lead,'utf8')).cookies;
  const context=await lead.context().browser().newContext({locale:'en-US'});await context.addCookies(cookies);
  await context.addCookies([{name:'codezero_locale',value:'en',url:baseURL}]);
  const page=await context.newPage();await page.goto(url('/knowledge'));
  await expect(page.getByRole('heading',{name:'Ask Nara about your company'})).toBeVisible();await expect(page.getByRole('button',{name:'Ask',exact:true})).toBeVisible();await context.close();
 });
});
