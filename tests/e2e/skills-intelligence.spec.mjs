import {test,expect} from '@playwright/test';

test.describe('Eight connected opportunities · anonymous public UX',()=>{
 test('visitor selects a path and completes a local-only skill reflection',async({page})=>{
  await page.goto('/experiencia');
  await expect(page.getByRole('heading',{name:/Encuentra tu primer paso|Find your first step/i})).toBeVisible();
  await page.getByRole('button',{name:/Desarrollar mi equipo|Develop my team/i}).click();
  const next=page.getByText(/Tu siguiente paso recomendado|Your recommended next step/i);
  await expect(next).toBeVisible();
  const selects=page.locator('.gl-fieldset select');
  await expect(selects).toHaveCount(4);
  await selects.nth(0).selectOption('2');
  await selects.nth(1).selectOption('2');
  await selects.nth(2).selectOption('0');
  await selects.nth(3).selectOption('1');
  await expect(page.getByText(/Área para explorar:|Area to explore:/i)).toBeVisible();
  await page.getByRole('button',{name:/Reiniciar respuestas|Reset answers/i}).click();
  await expect(page.getByText(/Respuestas completadas: 0 de 4|Answers completed: 0 of 4/i)).toBeVisible();
  await page.reload();
  await expect(page.locator('.gl-fieldset select').nth(0)).toHaveValue('');
 });
 test('three executive perspectives disclose fictional data',async({page})=>{
  await page.goto('/experiencia');
  await page.getByRole('button',{name:/Administración|Administration/i}).click();
  await expect(page.getByText(/Personas ficticias|Fictional people/i)).toBeVisible();
  await page.getByRole('button',{name:/Team Leader|Responsable d'équipe|Líder de equipe/i}).click();
  await expect(page.locator('.gl-team li')).toHaveCount(5);
  await page.getByRole('button',{name:/Profesional|Individual|Professionnel/i}).click();
  await expect(page.getByText(/Revisiones ficticias|Fictional reviews/i)).toBeVisible();
 });
 test('Prisma public experience keeps its own interactive choice engine',async({page})=>{
  await page.goto('/experiencia');
  await expect(page.locator('.public-prisma-tree')).toBeVisible();
  await expect(page.locator('.ppt-node').first()).toBeVisible();
  await page.locator('.ppt-presets button').first().click();
  await expect(page.locator('.ppt-node.visited').first()).toBeVisible();
 });
 test('mobile experience has no horizontal body overflow',async({page,isMobile})=>{
  await page.goto('/experiencia');
  const width=await page.evaluate(()=>({body:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth}));
  expect(width.body).toBeLessThanOrEqual(width.viewport+1);
  await expect(page.locator('.gl-experience')).toBeVisible();
 });
 test('public trust center links to actual policies and disclaimers',async({page})=>{
  await page.goto('/confianza');
  await expect(page.getByRole('heading',{level:1,name:/Aprender con evidencia requiere claridad sobre los datos/i})).toBeVisible();
  for(const href of ['/privacy','/terms','/refunds','/contact'])await expect(page.locator('a[href="'+href+'"]').first()).toBeVisible();
 });
});
test('anonymous cannot export private career evidence',async({request})=>{
 const result=await request.get('/api/pasaporte/evidencias',{maxRedirects:0});
 expect([401,403]).toContain(result.status());
 expect(result.headers()['cache-control']).toContain('no-store');
});
