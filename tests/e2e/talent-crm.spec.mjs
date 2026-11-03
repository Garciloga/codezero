import {test,expect} from '@playwright/test';

const RECRUITER_ID='00000000-0000-4000-8000-0000000000a2';
const as=async(context,role)=>{await context.clearCookies();await context.addCookies([{name:'talent_fixture_actor',value:role,url:'http://127.0.0.1:3297'}]);};
const form=(page,name)=>page.getByRole('form',{name,exact:true});
const status=(page)=>page.getByRole('status');
async function click(page,name){await page.getByRole('button',{name,exact:true}).click();await expect(status(page)).toBeVisible();}
async function createClient(page,name,tier,exclusive=false){
 await page.goto('/admin/talent');
 const f=form(page,'Nuevo lead');
 await f.locator('[name=name]').fill(name);await f.locator('[name=industry]').fill('Logística');
 await f.getByRole('button',{name:'Crear lead'}).click();
 await expect(page.getByRole('heading',{level:1})).toContainText(name);
 await click(page,'Pasar a Calificado');await click(page,'Pasar a Cliente');
 await expect(page.getByTestId('account-status')).toHaveText('Cliente');
 const c=form(page,'Nuevo servicio');
 await c.locator('[name=tier]').selectOption(tier);
 if(exclusive)await c.locator('[name=exclusive]').check();
 if(tier==='rpo')await c.locator('[name=max_active]').fill('3');
 await c.getByRole('button',{name:'Contratar servicio'}).click();
 await expect(status(page)).toHaveAttribute('data-result','saved');
 return page.url();
}
async function createVacancy(page,title,{diagnosis=false,exclusive=false}={}){
 const f=form(page,'Crear vacante');
 if(diagnosis)await f.locator('[name=diagnosis_id]').selectOption({index:1});
 await f.locator('[name=title]').fill(title);
 await f.locator('[name=operational_problem]').fill('Inventario con 8% de mermas mensuales en el turno nocturno');
 await f.locator('[name=skills]').fill('Control de inventarios:4:req\nLiderazgo:3:req\nWMS:2');
 await f.locator('[name=budget_min]').fill('30000');await f.locator('[name=budget_max]').fill('42000');
 await f.locator('[name=contract_id]').selectOption({index:1});
 if(exclusive)await f.locator('[name=exclusive]').check();
 await f.getByRole('button',{name:'Generar con Vacancy Architect'}).click();
 await expect(page.getByTestId('vacancy-status')).toHaveText('Borrador');
 return page.url().split('?')[0];
}

test('owner: lead → client → diagnosis → Vacancy Architect → pipeline/SLA → filled → safe archive with audit timeline',async({page,context})=>{
 await as(context,'owner');
 const name='Almacenes Sur '+Date.now();
 await createClient(page,name,'professional',true);
 const d=form(page,'Nuevo diagnóstico');
 await d.locator('[name=problem]').fill('Mermas de inventario del 8% y conteos cíclicos atrasados');
 await d.locator('[name=impact]').fill('Pérdida de margen de 2 puntos');
 await d.locator('[name=urgency]').fill('5');
 await d.getByRole('button',{name:'Guardar diagnóstico'}).click();
 await expect(page.getByText('Urgencia 5/5')).toBeVisible();
 await expect(page.getByTestId('capacity-professional')).toHaveText('0/3');

 const vacancy=await createVacancy(page,'Jefe de inventarios',{diagnosis:true,exclusive:true});
 await expect(page.getByRole('cell',{name:'Resolución del problema operativo'})).toBeVisible();
 // Edit the generated profile; scorecard must still total 100.
 const p=form(page,'Editar perfil');
 await p.locator('[name=summary]').fill('Jefe de inventarios que reduzca mermas por debajo del 2% en 90 días.');
 const bad=(await p.locator('[name=scorecard]').inputValue()).replace(/\|(\d+)\|/,(_,w)=>'|'+(Number(w)+5)+'|');
 await p.locator('[name=scorecard]').fill(bad);
 await p.getByRole('button',{name:'Guardar perfil y scorecard'}).click();
 await expect(status(page)).toHaveAttribute('data-result','SCORECARD_WEIGHTS_NOT_100');
 await form(page,'Editar perfil').locator('[name=summary]').fill('Jefe de inventarios que reduzca mermas por debajo del 2% en 90 días.');
 await form(page,'Editar perfil').getByRole('button',{name:'Guardar perfil y scorecard'}).click();
 await expect(status(page)).toHaveAttribute('data-result','saved');

 for(const s of ['Revisión de intake','Aprobada','Búsqueda'])await click(page,'Pasar a '+s);
 await expect(page.getByTestId('vacancy-status')).toHaveText('Búsqueda');
 await expect(form(page,'Editar perfil')).toHaveCount(0);
 const add=form(page,'Agregar candidato');
 await add.locator('[name=display_name]').fill('Candidata Uno');await add.getByRole('button',{name:'Agregar al pipeline'}).click();
 await expect(page.getByRole('cell',{name:'Candidata Uno',exact:true})).toBeVisible();
 await click(page,'Pasar a Entrevistas');await click(page,'Pasar a Oferta');
 await click(page,'Pasar a Cubierta');
 await expect(status(page)).toHaveAttribute('data-result','HIRED_CANDIDATE_REQUIRED');
 const m=form(page,'Mover Candidata Uno');
 await m.locator('[name=stage]').selectOption('offer');await m.locator('[name=status]').selectOption('hired');
 await m.getByRole('button',{name:'Actualizar'}).click();
 await expect(page.getByRole('cell',{name:'hired',exact:true})).toBeVisible();
 const w=form(page,'Registrar tiempo');
 await w.locator('[name=minutes]').fill('90');await w.locator('[name=cost]').fill('750');
 await w.getByRole('button',{name:'Registrar'}).click();
 await expect(page.getByText('1.5 h')).toBeVisible();
 await click(page,'Pasar a Cubierta');await click(page,'Pasar a Archivada');
 await expect(page.getByTestId('vacancy-status')).toHaveText('Archivada');
 await expect(page.getByRole('button',{name:/^Pasar a/})).toHaveCount(0);
 const tl=page.getByRole('list',{name:'Línea de tiempo auditable'});
 await expect(tl).toContainText('vacancy.created');
 await expect(tl).toContainText('filled → archived');
 await expect(tl).toContainText('vacancy.updated · profile');

 await page.goto('/admin/talent?vstatus=archived');
 await expect(page.getByRole('link',{name:'Jefe de inventarios'}).first()).toBeVisible();
 await page.goto('/admin/talent?vstatus=active&vq=Jefe de inventarios');
 await expect(page.getByText('Sin vacantes con estos filtros.')).toBeVisible();
 expect(vacancy).toContain('/vacantes/');
});

test('isolation and capacity: recruiter sees only the assigned client; Essential capacity and permissions enforced',async({page,context})=>{
 await as(context,'owner');
 const stamp=Date.now(),nameA='Cliente Asignado '+stamp,nameB='Cliente Ajeno '+stamp;
 const urlA=await createClient(page,nameA,'essential');
 const assign=form(page,'Asignar reclutador');
 await assign.locator('[name=user_id]').fill(RECRUITER_ID);await assign.getByRole('button',{name:'Asignar'}).click();
 await expect(status(page)).toHaveAttribute('data-result','saved');
 const v1=await createVacancy(page,'Operador A1');
 for(const s of ['Revisión de intake','Aprobada'])await click(page,'Pasar a '+s);
 await page.goto(urlA.split('?')[0]);
 await createVacancy(page,'Operador A2');
 await click(page,'Pasar a Revisión de intake');await click(page,'Pasar a Aprobada');
 await expect(status(page)).toHaveAttribute('data-result','CAPACITY_EXCEEDED');
 await page.goto(urlA.split('?')[0]);
 await expect(page.getByTestId('capacity-essential')).toHaveText('1/1');
 const bPath=new URL(await createClient(page,nameB,'rpo')).pathname;
 const bVacancy=await createVacancy(page,'Analista B');

 await as(context,'recruiter');
 await page.goto('/admin/talent');
 await expect(page.getByRole('link',{name:nameA})).toBeVisible();
 await expect(page.getByText(nameB)).toHaveCount(0);
 await expect(page.getByText('Analista B')).toHaveCount(0);
 await expect(form(page,'Nuevo lead')).toHaveCount(0);
 await expect(page.getByText('Horas operativas')).toHaveCount(0);
 expect((await page.goto(bPath)).status()).toBe(404);
 expect((await page.goto(new URL(bVacancy).pathname)).status()).toBe(404);
 // Forged post against the other client is refused server-side.
 const accountB=bPath.split('/').pop();
 const forged=await page.request.post('/api/admin/talent',{headers:{origin:'http://127.0.0.1:3297'},form:{action:'add_diagnosis',account_id:accountB,problem:'Intento de escritura cruzada',impact:'Ninguno',urgency:'3',return_to:'/admin/talent'},maxRedirects:0});
 expect(forged.status()).toBe(303);
 expect(forged.headers().location).toContain('result=FORBIDDEN');
 // Recruiter works on the assigned client but cannot approve or contract services.
 await page.goto(new URL(v1).pathname);
 await expect(page.getByTestId('vacancy-status')).toHaveText('Aprobada');
 await expect(page.getByRole('button',{name:'Pasar a Búsqueda'})).toBeVisible();
 await page.goto(new URL(urlA).pathname);
 await expect(form(page,'Nuevo servicio')).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Pasar a Archivado'})).toHaveCount(0);
});
