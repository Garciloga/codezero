import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {nextStepEmptyState} from '../lib/next-step-empty.mjs';

test('no activity and no certificate means NOT completed and no dead link',()=>{
  const empty=nextStepEmptyState(false);
  assert.equal(empty.title,'Aún no hay actividades disponibles');
  assert.equal(empty.href,null);
  assert.equal(empty.action,null);
  assert.doesNotMatch(JSON.stringify(empty),/completada|certificados|Empezar/i);
});

test('verified completion shows only real certified outcome',()=>{
  const verified=nextStepEmptyState(true);
  assert.equal(verified.title,'Tu ruta está completada');
  assert.equal(verified.href,'/certificate');
  assert.equal(verified.action,'Ver certificado');
});

test('dashboard passes evidence to NextStep and no fallback to nonexistent /certificates',()=>{
  const dashboard=readFileSync(new URL('../app/dashboard/page.tsx',import.meta.url),'utf8');
  const nextStep=readFileSync(new URL('../app/components/next-step.tsx',import.meta.url),'utf8');
  assert.match(dashboard,/<NextStepCard completionVerified=\{Boolean\(certificate\)\}/);
  assert.match(nextStep,/const emptyState=next\?null:nextStepEmptyState\(completionVerified\)/);
  assert.match(nextStep,/\{next \? <Link prefetch=\{false\}/);
  assert.doesNotMatch(nextStep,/next\?\.href\?\?'\/certificates'/);
  assert.match(dashboard,/if \(!user\) redirect\("\/login"\)/);
});
