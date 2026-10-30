import {test,expect} from '@playwright/test';
import {RELEASE_FIXTURE_LOGIN,RELEASE_PERSONAS} from '../../scripts/release-supabase-fixture.mjs';
import {NARA_PREPARE_BUTTON_LABEL} from '../../lib/nara-support-copy.mjs';
import {createNaraTicketDraft,NARA_TICKET_DRAFT_KEY} from '../../lib/nara-ticket-draft.mjs';

// The release fixture is synthetic: never connect these tests to production.
// This suite proves browser form transitions, NOT real Supabase customer tickets.
async function signIn(page,persona){
 await page.goto('/login');
 await page.locator('input[name="email"]').fill(RELEASE_PERSONAS[persona].email);
 await page.locator('input[name="password"]').fill(RELEASE_FIXTURE_LOGIN);
 const response=page.waitForResponse(r=>r.url().endsWith('/api/auth/login'));
 await page.locator('form button[type="submit"]').click();
 expect((await response).status()).toBe(200);
 await expect(page).toHaveURL(/\/inicio(?:\?|$)/);
}
test('Nara transfers a reviewed draft once, never posts a ticket, and reload clears fields',async({page})=>{
 await signIn(page,'learner');
 const sent=[];
 page.on('request',request=>{
   if(request.method()==='POST'&&request.url().includes('/api/support/tickets'))
     sent.push(request.url());
 });
 await page.goto('/help');
 await expect(page.getByRole('heading',{name:/Nara/}).first()).toBeVisible();
 await page.locator('#nara-question').fill('La aplicación Android se cierra cuando la abro');
 await page.locator('#nara-question').press('Enter');
 await expect(page.getByRole('heading',{name:'Resumen de tu consulta'})).toBeVisible();
 await page.getByRole('button',{name:NARA_PREPARE_BUTTON_LABEL,exact:true}).click();
 await expect(page).toHaveURL(/\/help\/tickets(?:\?|$)/);
 await expect(page.locator('#ticket-subject')).toHaveValue(/La aplicación Android se cierra/);
 await expect(page.locator('#ticket-description')).toHaveValue(/La aplicación Android se cierra/);
 await expect(page.locator('#ticket-category')).toHaveValue('tecnico');
 await expect(page.locator('#ticket-module')).toHaveValue('android');
 await expect(page.getByRole('status').filter({hasText:'Nara preparó este borrador'})).toBeVisible();
 await expect(page.getByRole('alert').filter({hasText:'No se pudo recuperar el borrador'})).toHaveCount(0);
 expect(await page.evaluate(k=>sessionStorage.getItem(k),NARA_TICKET_DRAFT_KEY)).toBeNull();
 expect(sent).toEqual([]);
 await page.reload();
 await expect(page.locator('#ticket-subject')).toHaveValue('');
 await expect(page.locator('#ticket-description')).toHaveValue('');
 await expect(page.locator('#ticket-category')).toHaveValue('');
 await expect(page.locator('#ticket-module')).toHaveValue('');
 expect(sent).toEqual([]);
});
test('A forged draft from another account never prefills the authenticated ticket form',async({page})=>{
 await signIn(page,'owner');
 const foreign=createNaraTicketDraft(
   RELEASE_PERSONAS.learner.id,'Consulta de prueba perteneciente a otra cuenta',Date.now(),
   {details:['No debe mostrarse a otra identidad'],category:'cuenta',affectedModule:'account'}
 );
 expect(foreign).toBeTruthy();
 await page.evaluate(({key,value})=>sessionStorage.setItem(key,value),
   {key:NARA_TICKET_DRAFT_KEY,value:foreign});
 await page.goto('/help/tickets#nara-draft');
 await expect(page.getByRole('alert').filter({hasText:'No se pudo recuperar el borrador'})).toBeVisible();
 await expect(page.locator('#ticket-subject')).toHaveValue('');
 await expect(page.locator('#ticket-description')).toHaveValue('');
 await expect(page.locator('#ticket-module')).toHaveValue('');
 expect(await page.evaluate(k=>sessionStorage.getItem(k),NARA_TICKET_DRAFT_KEY)).toBeNull();
});
