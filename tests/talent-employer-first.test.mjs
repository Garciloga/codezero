import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import published from '../lib/position-curricula/published.json' with {type:'json'};
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
test('empresa usa catalogo canonico, permisos CRM y creacion draft existente',async()=>{
 const [page,ui,operations]=await Promise.all([
  read('app/talent/empresa/[organizationId]/page.tsx'),
  read('app/talent/empresa/[organizationId]/search.tsx'),
  read('lib/talent/operations/commands.ts'),
 ]);
 assert.ok(published.length>0,'el catálogo publicado debe tener posiciones');
 assert.match(page,/requireTalent\(organizationId,'vacancies.read','talent.pipeline'\)/);
 assert.match(ui,/position-curricula\/published.json/);
 assert.match(ui,/can_operate/);
 assert.match(ui,/action:'vacancy'/);
 assert.match(ui,/operation:'create'/);
 assert.match(ui,/program_key:program/);
 assert.match(operations,/published.some\(row=>row.key===program_key\)/);
 assert.doesNotMatch(ui,/talent_candidate_apply_v1|candidate_id/);
});
test('no se expone una bolsa de trabajo o accion de postularme',async()=>{
 const [ui,route,service,sql]=await Promise.all([
  read('app/talent/candidate/[organizationId]/portal.tsx'),
  read('app/api/talent/candidate/[organizationId]/route.ts'),
  read('lib/talent/candidate/server.ts'),
  read('supabase/manual/20261103_talent_job_board_shutdown.sql'),
 ]);
 assert.doesNotMatch(ui,/Buscar vacantes|Postularme|tab === "Oportunidades"/);
 assert.match(ui,/Mis procesos/);
 assert.match(route,/TALENT_JOB_BOARD_REMOVED/);
 assert.doesNotMatch(route,/talent_candidate_apply_v1/);
 assert.match(service,/applications.map\(a => a.vacancy_id\)/);
 assert.match(sql,/revoke all on function public.talent_candidate_apply_v1/);
 assert.match(sql,/portal_application_insert/);
 assert.match(sql,/talent_private.portal_owns/);
});

test('solo el propietario ejecuta el headhunting; cliente paga por servicio',async()=>{
 const [ui,portal,adminPage,adminApi,candidateApi,sourceKinds]=await Promise.all([
  read('app/talent/empresa/[organizationId]/search.tsx'),
  read('app/talent/candidate/[organizationId]/portal.tsx'),
  read('app/admin/talent/sourcing/page.tsx'),
  read('app/api/admin/talent/sourcing/route.ts'),
  read('app/api/talent/candidate/[organizationId]/route.ts'),
  read('lib/talent/network/model.ts'),
 ]);
 assert.match(ui,/Contrata headhunting especializado/);
 assert.match(ui,/Solicitar cotización de headhunting/);
 assert.match(ui,/Garciloga cotizará el servicio/);
 assert.doesNotMatch(ui,/CandidateDirectory|directory\/route|perfiles del directorio/);
 assert.match(adminPage,/staff\.profile\.role!=='owner'/);
 assert.match(adminApi,/staff\.profile\.role!=='owner'/);
 assert.doesNotMatch(portal,/talent\/participar|void submit\(e, "enroll"\)/);
 assert.match(candidateApi,/TALENT_INVITATION_REQUIRED/);
 assert.doesNotMatch(sourceKinds,/self_opt_in/);
});
test('sin rutas de marketplace ni registro voluntario',async()=>{
 const forbidden=[
  'app/talent/participar/page.tsx',
  'app/api/talent/directory/route.ts',
  'app/api/talent/empresa/[organizationId]/directory/route.ts',
  'app/talent/empresa/[organizationId]/candidate-directory.tsx',
  'lib/talent/directory/server.ts',
  'supabase/manual/20261103_talent_opt_in_directory.sql'
 ];
 for(const path of forbidden)
   await assert.rejects(read(path),{code:'ENOENT'},path+' must not exist');
});
