import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const catalog=read('lib/settings-catalog.ts');
const hub=read('app/ajustes/page.tsx');
const nav=read('lib/navigation-workspaces.ts');
const profile=read('app/profile/page.tsx');
const company=read('app/teams/[organizationId]/settings/page.tsx');
const attendance=read('app/asistencia/configuracion/page.tsx');
const academy=read('app/teams/[organizationId]/eco/settings/page.tsx');
const free=read('app/organizations/free/[organizationId]/page.tsx');
const notices=read('app/api/notifications/route.ts');
const emails=read('app/api/notifications/email-preferences/route.ts');

test('Every workspace displays Ajustes separately from the personal profile',()=>{
 assert.match(nav,/item\('Mi perfil','\/profile','person'\)/);
 assert.match(nav,/item\('Ajustes','\/ajustes','settings'\)/);
 assert.match(nav,/Ajustes de empresa/);
 assert.match(nav,/Ajustes de plataforma/);
 assert.match(nav,/if\(path==='\/ajustes'\)/);
 assert.match(nav,/if\(params\.has\('empresa'\)\)return 'company'/);
});
test('Settings hub checks the authenticated user, active company membership and module entitlement',()=>{
 assert.match(hub,/if\(!user\)redirect\('\/login'\)/);
 assert.match(hub,/if\(q\.empresa&&!selected\)notFound\(\)/);
 assert.match(hub,/if\(org&&!ctx\)notFound\(\)/);
 assert.match(hub,/companyContext\(org\)/);
 assert.match(hub,/has_module_access/);
 assert.match(hub,/tt_my_context/);
 assert.match(hub,/requireOwner\(user\.id\)/);
 assert.match(hub,/freeOrganizationsForCurrentUser\(\)/);
 assert.match(catalog,/\['owner','admin'\]/);
 assert.match(catalog,/\['owner','admin','manager','supervisor'\]/);
 assert.match(catalog,/if\(c\.platformOwner\)/);
});
test('The catalog contains only real configuration forms and anchors, not operational modules',()=>{
 for(const anchor of ['#marca','#equipos','#permisos','#ajustes','#politicas','#turnos','#festivos','#empleados','#geocercas','#sucursales','#proyectos','#dispositivo','#apariencia','#avisos','#correos']){
  assert.ok(catalog.includes(anchor),anchor);
 }
 assert.match(catalog,/\/admin\/business-modules/);
 assert.match(catalog,/\/admin\/p0-discounts/);
 assert.match(catalog,/\/eco\/settings/);
 assert.match(catalog,/\/organizations\/free\//);
 assert.doesNotMatch(catalog,/\/admin\/crm|\/asistencia\/equipo|\/asistencia\?empresa|\/teams\/[^\n]*\/academy/);
 for(const anchor of ['id="marca"','id="equipos"','id="permisos"'])assert.ok(company.includes(anchor),anchor);
 for(const anchor of ['id="ajustes"','id="politicas"','id="turnos"','id="festivos"','id="empleados"','id="geocercas"','id="sucursales"','id="proyectos"'])assert.ok(attendance.includes(anchor),anchor);
 assert.match(academy,/\/ajustes\?empresa=/);
 assert.match(free,/id="datos-organizacion"/);
 assert.match(free,/id="invitaciones"/);
});
test('Personal preferences now live in Ajustes and return to its anchors after save',()=>{
 for(const component of ['AppearanceSettings','NotificationPreferences','NotificationEmailPreferences']){
  assert.match(hub,new RegExp('<'+component));
 }
 assert.doesNotMatch(profile,/<AppearanceSettings|<NotificationPreferences|<NotificationEmailPreferences/);
 assert.match(profile,/href="\/ajustes"/);
 assert.match(notices,/\/ajustes\?avisos=guardado#avisos/);
 assert.match(notices,/\/ajustes\?avisos=error#avisos/);
 assert.match(emails,/\/ajustes\?correo=/);
 assert.match(hub,/MobilePushSettings/);
 assert.match(hub,/MobileWidgetSettings/);
});
test('Responsive settings layout does not expose unpublished module controls',()=>{
 const css=read('app/ajustes/ajustes.css');
 assert.match(css,/\.settings-items/);
 assert.match(css,/@media\(max-width:780px\)/);
 assert.match(css,/@media\(max-width:460px\)/);
 assert.match(catalog,/academy360:canManageOrg|c\.academy360/);
 assert.match(catalog,/c\.discounts/);
 assert.match(catalog,/c\.timeTracking/);
});
