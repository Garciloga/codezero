import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('La capa de estabilidad móvil es posterior al rediseño previo',()=>{
 const shell=read('app/layout.tsx');
 assert.ok(shell.indexOf("mobile-layout-stability-20261120.css")>shell.indexOf("mobile-redesign-a-20261118.css"));
 const css=read('app/mobile-layout-stability-20261120.css');
 assert.match(css,/grid-template-columns:minmax\(0,1fr\) 40px 90px 40px/);
 assert.match(css,/\.inicio-tabs/);
 assert.match(css,/overflow-x:auto !important/);
 assert.match(css,/\.garciloga-mobile-tabs/);
});
test('Mostrar no tapa la contraseña en móvil',()=>{
 // Rediseño fase 2: el botón de mostrar vive dentro de la caja del campo (PasswordField), no encima del texto.
 const fields=read('app/ui/fields.tsx');
 assert.match(fields,/<span className="gui-end"><button type="button" className="gui-icon-btn" aria-pressed=\{visible\}/);
 const login=read('app/(public)/login/login-orbit-x.css');
 assert.match(login,/\.access-tabs:not\(#\\#\)\s*\{[^}]*grid-template-columns:\s*1fr 1fr/);
 assert.equal(login.includes('!important'),false);
 const form=read('app/(public)/login/page.tsx');
 assert.match(form,/<PasswordField id="password" name="password"/);
 assert.match(form,/autoComplete="email"/);
});
test('El formulario de partner conserva acción, scopes y consentimiento por defecto',()=>{
 const source=read('app/admin/talent/sourcing/page.tsx');
 const segment=source.split('<section className="card" aria-labelledby="partner-h">')[1]?.split('</section>')[0];
 assert.ok(segment,'debe existir el formulario de partner');
 assert.match(segment,/action="\/api\/admin\/talent\/sourcing"/);
 assert.match(segment,/method="post" className="talent-partner-form"/);
 assert.match(segment,/className="talent-partner-scopes"/);
 assert.match(segment,/className="talent-partner-scope"/);
 assert.match(segment,/name="scopes" value=\{p\} defaultChecked=\{p==='share_with_partner'\}/);
 assert.match(segment,/<span>\{PURPOSE_LABELS\[p\]\}<\/span>/);
 assert.match(segment,/type="submit" className="btn">Alta de partner/);
 const css=read('app/mobile-layout-stability-20261120.css');
 assert.match(css,/\.talent-partner-scope input\[type="checkbox"\]/);
 assert.match(css,/width:20px !important;height:20px !important/);
});
