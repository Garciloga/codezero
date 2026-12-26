// Utilidades de las pruebas E2E de Business Expansion: sesiones, y los controles de app/ui (React Aria).
import {expect} from '@playwright/test';
export const env={
 org:process.env.BUSINESS_OPS_QA_ORG||'00000000-0000-4000-8000-000000000001',
 foreign:process.env.BUSINESS_OPS_QA_FOREIGN_ORG||'00000000-0000-4000-8000-000000000002',
 lead:process.env.BUSINESS_OPS_QA_LEAD_STATE,member:process.env.BUSINESS_OPS_QA_MEMBER_STATE,
 foreignLead:process.env.BUSINESS_OPS_QA_FOREIGN_STATE,owner:process.env.BUSINESS_OPS_QA_OWNER_STATE,
 // Subir y descargar usan la clave de servidor de Supabase; sólo se prueban si el entorno la tiene.
 files:process.env.BUSINESS_OPS_QA_FILES==='1',
};
export const LEAD_NAME='QA Lider A',MEMBER_NAME='QA Colaborador A';
export const ready=Boolean(env.lead&&env.member&&env.foreignLead);
/** Abre una página con la sesión indicada, con el mismo dispositivo del proyecto. */
export async function as(browser,testInfo,state){
 const {browserName:_b,defaultBrowserType:_d,launchOptions:_l,...device}=testInfo.project.use;
 const context=await browser.newContext({...device,storageState:state});
 // La persona ya respondió el aviso de medición opcional (sin él, el aviso cubre los botones del final de la pantalla).
 await context.addInitScript(()=>localStorage.setItem('garciloga:optional-analytics-consent:v1','rejected'));
 return context.newPage();
}
/** Tarjeta por su título exacto. Por CSS: con una lista abierta, app/ui oculta el resto a la accesibilidad. */
export const card=(page,title)=>page.locator('section').filter({has:page.locator('h2').getByText(title,{exact:true})}).first();
export const row=(scope,text)=>scope.getByRole('listitem').filter({hasText:text}).first();
/** En pantallas táctiles se toca con el dedo: con ratón, la hoja inferior abre bajo el puntero y al soltar elige lo que quede ahí. */
const press=async(page,target)=>await page.evaluate(()=>navigator.maxTouchPoints>0)?target.tap():target.click();
/** Elige una opción en Select de app/ui (en teléfono abre como hoja inferior). */
export async function choose(page,scope,label,option){
 await press(page,scope.locator('.gui-field').filter({hasText:label}).locator('button.gui-trigger').first());
 await press(page,page.getByRole('option',{name:option}).first());
 await expect(page.getByRole('listbox')).toHaveCount(0);
}
/** Agrega una opción en MultiSelect de app/ui. */
export async function add(page,scope,label,option){
 const box=scope.getByRole('combobox',{name:label});
 await press(page,box);await box.fill(option);
 await press(page,page.getByRole('option',{name:option}).first());
 await expect(scope.locator('.gui-chip').filter({hasText:option})).toBeVisible();
 if(await page.getByRole('listbox').count())await page.keyboard.press('Escape');
 await expect(page.getByRole('listbox')).toHaveCount(0);
}
/** Escribe una fecha ISO en DatePicker de app/ui. */
export async function setDate(scope,label,iso){
 const [y,m,d]=iso.split('-'),field=scope.locator('.gui-field').filter({hasText:label}).first();
 for(const [type,value] of [['day',d],['month',m],['year',y]]){await field.locator(`[data-type="${type}"]`).click();await field.page().keyboard.type(value);}
 await field.page().keyboard.press('Tab');
}
export const day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
/** Envía un formulario y espera la respuesta del servidor, no sólo la URL: así dos envíos seguidos no se confunden. */
export async function submit(page,button,error){
 const [response]=await Promise.all([page.waitForResponse(r=>r.request().method()==='POST'&&/\/business\//.test(r.url())),button.click()]);
 await response.finished();
 await expect(page).toHaveURL(error?new RegExp('[?&]error='+error):/[?&]ok=1/);
}
/** Ni la página ni un formulario se salen de la pantalla. */
export async function fits(page){expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth),page.url()).toBeLessThanOrEqual(1);}
