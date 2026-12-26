// Garciloga Business Intelligence · E2E con usuarios reales de QA. Crea datos: sólo contra Supabase QA con cuentas
// sintéticas (scripts/qa/business-ops-sessions.mjs). Sin sesiones, los flujos autenticados se omiten (NOT RUN).
import {test,expect} from '@playwright/test';
import {env,ready,as,card,row,choose,submit,fits} from '../helpers/business-e2e.mjs';
const {org:ORG,foreign:FOREIGN}=env;
const MODULES=['quality','customer-health','talent-match','process-intelligence','voice','services'];
const uri=(m,o=ORG)=>'/business/intelligence/'+o+'/'+m;

test.describe('límites anónimos',()=>{
 for(const mod of MODULES)test('sin sesión '+mod+' redirige a login',async({page})=>{await page.goto(uri(mod));await expect(page).toHaveURL(/\/login/);});
 test('la aprobación de módulos pide sesión',async({page})=>{await page.goto('/admin/business-modules');await expect(page).toHaveURL(/\/login/);});
});

test.describe('usuarios reales (QA)',()=>{
 test.skip(!ready,'NOT RUN: faltan las sesiones sintéticas de QA');
 let lead,member,foreign,stamp;
 test.beforeAll(async({browser},info)=>{
  lead=await as(browser,info,env.lead);member=await as(browser,info,env.member);foreign=await as(browser,info,env.foreignLead);
  stamp=info.project.name+' '+Date.now().toString(36);
 });
 test.afterAll(async()=>{for(const p of [lead,member,foreign])await p?.context().close();});
 const history=page=>card(page,'Historial registrado');
 /** La líder de la empresa B abre el mismo módulo en su empresa y no encuentra el registro de A. */
 const hidden=async(mod,text)=>{await foreign.goto(uri(mod,FOREIGN));await expect(foreign.getByRole('heading',{level:1})).toBeVisible();await expect(foreign.getByText(text)).toHaveCount(0);};

 test('los seis módulos caben en pantalla y respetan rol y empresa',async()=>{
  for(const mod of MODULES){
   expect((await lead.goto(uri(mod))).status()).toBe(200);await expect(lead.getByRole('navigation',{name:'Módulos de inteligencia empresarial'})).toBeVisible();await expect(lead.getByText('Datos no disponibles')).toHaveCount(0);await fits(lead);
   expect((await member.goto(uri(mod))).status()).toBe(['quality','customer-health','process-intelligence'].includes(mod)?404:200);
   expect((await lead.goto(uri(mod,FOREIGN))).status()).toBe(404);expect((await foreign.goto(uri(mod))).status()).toBe(404);
  }
 });
 test('Quality y Process Intelligence: usan tareas reales de Operations',async()=>{
  const title='Tarea evaluada '+stamp,kpi=async()=>{await lead.goto(uri('process-intelligence'));return Number(await lead.locator('div').filter({has:lead.getByText('Tareas observadas',{exact:true})}).last().locator('strong').innerText());};
  const before=await kpi();
  await lead.goto(`/business/operations/${ORG}/processes`);const form=card(lead,'Nueva tarea');await form.getByLabel('Título').fill(title);await submit(lead,form.getByRole('button',{name:'Crear'}));
  expect(await kpi()).toBe(before+1);
  await lead.goto(uri('quality'));const review=card(lead,'Registrar revisión verificable');
  await choose(lead,review,'Tarea observada',title);await choose(lead,review,'Resultado','Requiere mejora');await review.getByLabel('Evidencia o motivo').fill('Faltó adjuntar el acuse '+stamp);await submit(lead,review.getByRole('button',{name:'Guardar revisión'}));
  const item=row(history(lead),'Faltó adjuntar el acuse '+stamp);await expect(item).toContainText(title);await expect(item).toContainText('needs improvement');
  await hidden('quality',new RegExp(stamp));
 });
 test('Customer Health: observación con evidencia obligatoria',async()=>{
  await lead.goto(uri('customer-health'));const form=card(lead,'Registrar señal de cliente');
  await form.getByLabel('Referencia de cliente').fill('Cliente '+stamp);await choose(lead,form,'Situación documentada','Requiere atención');
  await form.getByRole('button',{name:'Registrar observación'}).click();await expect(lead).not.toHaveURL(/ok=1/);
  await form.getByLabel('Evidencia o fuente').fill('Dos incidencias abiertas en la semana');await submit(lead,form.getByRole('button',{name:'Registrar observación'}));
  await expect(row(history(lead),'Cliente '+stamp)).toContainText('attention');await hidden('customer-health',new RegExp(stamp));
 });
 test('Talent Match: publicar, expresar interés y cerrar',async()=>{
  await lead.goto(uri('talent-match'));const form=card(lead,'Crear oportunidad de desarrollo');
  await form.getByLabel('Nombre de la oportunidad').fill('Mentoría '+stamp);await form.getByLabel(/Habilidades solicitadas/).fill('análisis, SQL');await submit(lead,form.getByRole('button',{name:'Publicar oportunidad interna'}));
  await member.goto(uri('talent-match'));await expect(card(member,'Crear oportunidad de desarrollo')).toHaveCount(0);
  const mine=()=>row(history(member),'Mentoría '+stamp);await expect(mine().getByRole('button',{name:'Cerrar'})).toHaveCount(0);await submit(member,mine().getByRole('button',{name:'Me interesa'}));
  await expect(mine()).toContainText('Interés registrado');await expect(mine().getByRole('button',{name:'Me interesa'})).toHaveCount(0);
  await lead.goto(uri('talent-match'));const item=()=>row(history(lead),'Mentoría '+stamp);await expect(item()).toContainText('Intereses registrados: 1');
  await submit(lead,item().getByRole('button',{name:'Cerrar'}));await expect(item()).toContainText('closed');await hidden('talent-match',new RegExp(stamp));
 });
 test('Voice: un comentario privado sólo lo ve su autor',async()=>{
  const write=async(page,text,share)=>{await page.goto(uri('voice'));const form=card(page,'Expresar una observación');await form.getByLabel('Comentario').fill(text);if(share)await form.getByText('Compartir explícitamente con líderes de mi organización').click();await submit(page,form.getByRole('button',{name:'Guardar comentario'}));};
  const privado='Comentario privado '+stamp,shared='Comentario compartido '+stamp,leaders='Nota privada del líder '+stamp;
  await write(member,privado);await write(member,shared,true);await write(lead,leaders);
  await member.goto(uri('voice'));await expect(row(history(member),privado)).toContainText('Privado');await expect(row(history(member),shared)).toContainText('Compartido con líderes');await expect(member.getByText(leaders)).toHaveCount(0);
  await lead.goto(uri('voice'));await expect(lead.getByText(shared)).toBeVisible();await expect(lead.getByText(privado)).toHaveCount(0);await expect(lead.getByText(leaders)).toBeVisible();
  if(env.owner){const owner=await as(lead.context().browser(),test.info(),env.owner);await owner.goto(uri('voice'));await expect(owner.getByText(shared)).toBeVisible();for(const t of [privado,leaders])await expect(owner.getByText(t)).toHaveCount(0);await owner.context().close();}
  await hidden('voice',new RegExp(stamp));
 });
 test('Business Services: solicitar, atender y resolver',async()=>{
  await member.goto(uri('services'));const form=card(member,'Solicitar servicio empresarial');
  await choose(member,form,'Tipo de solicitud','Formación');await form.getByLabel('Asunto').fill('Taller '+stamp);await form.getByLabel('Necesidad y alcance').fill('Capacitar a cinco personas del área');await submit(member,form.getByRole('button',{name:'Crear solicitud'}));
  const mine=()=>row(history(member),'Taller '+stamp);await expect(mine()).toContainText('submitted');await expect(mine().getByRole('button',{name:'Actualizar'})).toHaveCount(0);
  await lead.goto(uri('services'));const item=()=>row(history(lead),'Taller '+stamp);
  await submit(lead,item().getByRole('button',{name:'Actualizar',exact:true}));await expect(item()).toContainText('in progress');
  await choose(lead,item(),'','Resuelta');await submit(lead,item().getByRole('button',{name:'Actualizar',exact:true}));await expect(item()).toContainText('resolved');
  await member.goto(uri('services'));await expect(mine()).toContainText('resolved');await fits(member);await hidden('services',new RegExp(stamp));
 });
});
