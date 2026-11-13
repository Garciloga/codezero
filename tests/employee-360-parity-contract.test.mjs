import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const page=readFileSync(resolve(root,'app/teams/[organizationId]/person/[userId]/page.tsx'),'utf8');
const css=readFileSync(resolve(root,'app/teams/[organizationId]/person/[userId]/employee-profile-360.module.css'),'utf8');
const personal=readFileSync(resolve(root,'app/teams/[organizationId]/mi-trayectoria/my-trajectory.module.css'),'utf8');

test('employee dossier remains server-authorized before loading any private record',()=>{
  const auth=page.indexOf('await requireOrganization(organizationId');
  const permitted=page.indexOf('if(!permitted)redirect');
  const adminReads=page.indexOf('createAdminSupabase().from(');
  const dossier=page.indexOf('loadEnterprisePersonDossier(d,organizationId,userId');
  const view=page.indexOf('  return (\n    <LocalizedContent>');
  assert.ok(auth>=0&&permitted>auth&&adminReads>permitted&&dossier>permitted&&view>dossier);
  for(const match of page.matchAll(/createAdminSupabase\(\)\.from\(/g))assert.ok(match.index>permitted);
  assert.match(page,/const person = d\.people\.find\(\(p\) => p\.user_id === userId\)/);
  assert.match(page,/teamAccess\?\.data\?\.some/);
  assert.match(page,/grants\?\.data\?\.some/);
  assert.match(page,/memberId=\{userId\}/);
  assert.doesNotMatch(page,/\bprismaPositionQaEnabled\b|positionEditorManifest|positionSeason\(/);
});

test('employee and personal routes share Garciloga visual tokens and useful navigation',()=>{
  for(const selector of ['.root','.hero','.eyebrow','.private','.topActions','.footer']){
    assert.ok(css.includes(selector),selector+' missing for dossier');
    assert.ok(personal.includes(selector),selector+' missing for personal trajectory');
  }
  assert.match(css,/var\(--vivo-text/);
  assert.match(css,/var\(--vivo-primary/);
  assert.match(css,/@media\(max-width:680px\)/);
  assert.match(css,/focus-visible/);
  assert.match(page,/aria-label="Secciones del expediente"/);
  assert.match(page,/href=\{base\+'\/suite-360\?vista=personas'\}/);
  assert.match(page,/self&&<Link prefetch=\{false\} href=\{base\+'\/mi-trayectoria'\}/);
});

test('employee dashboard does not invent progress or open private preview content',()=>{
  assert.match(page,/Number\.isSafeInteger\(person\.total\)/);
  assert.match(page,/assigned!==null&&assigned>0&&completed!==null&&completed<=assigned/);
  assert.match(page,/skill\.score!==null/);
  assert.match(page,/preview&&<section className=\{styles\.moduleSection\}/);
  assert.match(page,/No se calculan puntuaciones de muestra/);
  assert.match(page,/Sin asignaciones no se infiere un porcentaje/);
  assert.match(page,/Acceso empresarial autorizado/);
  assert.match(page,/EnterprisePersonDossier data=\{dossier\}/);
  assert.match(page,/EnterprisePerformanceDossier data=\{performance\}/);
  assert.match(page,/SkillBars skills=\{person\.competencies\}/);
});
