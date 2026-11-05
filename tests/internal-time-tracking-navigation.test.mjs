import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const nav=read('lib/navigation-workspaces.ts');
const companyModules=read('app/teams/[organizationId]/modules/page.tsx');
const timePage=read('app/asistencia/page.tsx');
const timeTeam=read('app/asistencia/equipo/page.tsx');
const timeConfig=read('app/asistencia/configuracion/page.tsx');

test('company navigation exposes a distinct time-tracking workspace with explicit organization',()=>{
 assert.match(nav,/group\('ASISTENCIA Y TIEMPO',org&&c\.timeTracking/);
 assert.match(nav,/Clock In · Mi asistencia/);
 assert.match(nav,/Time Tracking · Equipo/);
 assert.match(nav,/Asistencia · Configuración/);
 assert.match(nav,/\/asistencia\\?empresa=/);
 assert.match(nav,/\/asistencia\/equipo\\?empresa=/);
 assert.match(nav,/\/asistencia\/configuracion\\?empresa=/);
 assert.match(nav,/c\.timeTracking\?\[item\('Mi asistencia · Clock In'/);
});

test('internal Enterprise module hub renders without optional paid add-ons feature flag',()=>{
 assert.match(companyModules,/const internal=await isPlatformInternalOrganization\(org\);/);
 assert.match(companyModules,/if\(internal\)\{/);
 assert.match(companyModules,/return <LocalizedContent>/);
 assert.ok(companyModules.indexOf('if(internal){')<companyModules.indexOf('if(!suiteModulesEnabled())notFound()'));
 assert.match(companyModules,/Módulos de mi organización/);
 assert.match(companyModules,/Clock In · Time Tracking/);
 assert.match(companyModules,/Time Tracking de mi equipo/);
 assert.match(companyModules,/Configurar asistencia y turnos/);
 assert.match(companyModules,/Sin cargo/);
 assert.match(companyModules,/historial Free de Time Off/);
});

test('time tracking links point to existing authenticated pages',()=>{
 assert.match(timePage,/asistenciaContext\(empresa\)/);
 assert.match(timePage,/<Checada organizationId=/);
 assert.match(timeTeam,/asistenciaContext\(empresa\)/);
 assert.match(timeTeam,/Asistencia del equipo/);
 assert.match(timeConfig,/asistenciaContext\(empresa\)/);
 assert.match(timeConfig,/Políticas de asistencia/);
});
