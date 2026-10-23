import {test,expect} from '@playwright/test';

test('program search submits with the keyboard and clears to the current catalogue',async({page})=>{
 await page.goto('/programas');
 const total=await page.locator('.editorial-program').count();
 expect(total).toBe(9);
 await page.getByRole('searchbox').fill('Customer Success');
 await page.getByRole('searchbox').press('Enter');
 await expect(page).toHaveURL(/q=Customer\+Success/);
 expect(await page.locator('.editorial-program').count()).toBeGreaterThan(0);
 await expect(page.locator('#program-results')).toHaveAccessibleName('Resultados de programas');
 await page.getByRole('link',{name:'Limpiar búsqueda',exact:true}).click();
 await expect(page.locator('.editorial-program')).toHaveCount(total);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test('content search handles accents, empty results and untrusted input',async({page})=>{
 await page.goto('/programas?q=retenci%C3%B3n');
 const matches=await page.locator('.editorial-program').count();
 expect(matches).toBeGreaterThan(0);
 await page.goto('/programas?q=RETENCION');
 await expect(page.locator('.editorial-program')).toHaveCount(matches);
 await page.goto('/programas?q='+encodeURIComponent('<script>window.compromised=1</script>'));
 await expect(page.locator('.editorial-program')).toHaveCount(0);
 await expect(page.getByText('No encontramos programas con ese término.')).toBeVisible();
 expect(await page.evaluate(()=>window.compromised)).toBeUndefined();
});

test('catalogue detail preserves fifteen keyboard-accessible level destinations',async({page})=>{
 await page.goto('/programas');
 await page.locator('.editorial-program a').first().click();
 const languageIds=await page.locator('.language-selector select').evaluateAll(nodes=>nodes.map(node=>node.id));
 expect(new Set(languageIds).size).toBe(languageIds.length);
 const navigation=page.getByRole('navigation',{name:'Ir directamente a un nivel'});
 await expect(navigation.getByRole('link')).toHaveCount(15);
 await navigation.getByRole('link',{name:'Nivel 15',exact:true}).focus();
 await page.keyboard.press('Enter');
 await expect(page).toHaveURL(/#nivel-15$/);
 await expect(page.locator('#nivel-15')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

for(const [locale,label] of [['es','Buscar por nombre, puesto o contenido'],['en','Search by name, role or content'],['pt','Buscar por nome, cargo ou conteúdo'],['fr','Rechercher par nom, poste ou contenu']]){
 test('catalogue search has a translated accessible label: '+locale,async({page,context})=>{
  await context.addCookies([{name:'codezero_locale',value:locale,url:'http://127.0.0.1:3295'}]);
  await page.goto('/programas');
  await expect(page.getByRole('searchbox',{name:label,exact:true})).toBeVisible();
 });
}

test('Android distribution is unavailable until verified metadata is configured',async({page,request})=>{
 await page.goto('/descargas');
 await expect(page.getByRole('status')).toContainText('Descarga temporalmente no disponible');
 await expect(page.getByRole('link',{name:'Descargar APK para Android'})).toHaveCount(0);
 expect((await request.get('/descargas/android.apk')).status()).toBe(404);
});
