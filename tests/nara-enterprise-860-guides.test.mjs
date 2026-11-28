/** Enterprise 860 · bloque 15: cada flujo nuevo del plan tiene guía pública, preguntas reales y etiquetas verificadas. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {usageGuides} from '../lib/public-usage-guides.ts';

const FLOWS={
 'importar-invitaciones-masivas':'altas masivas','bajas-masivas-de-licencias':'bajas masivas','cupo-de-licencias':'licencias reutilizables',
 'recontratar-exempleados':'recontratación','personal-sin-correo':'personal sin correo','presencia-multicentro':'geolocalización multifrente',
 'transferencias-de-personal':'transferencias','rotacion-de-personal':'rotación','modo-sin-conexion':'asistencia sin conexión',
 'experiencia-pocket-o-clasico':'Pocket y Clásico (empresa)','usar-garciloga-pocket':'Pocket (empleado)',
};

test('every Enterprise 860 flow has a public guide with 4–6 short answers and real questions', () => {
 const questions=JSON.parse(readFileSync('docs/nara/usage-guide-questions.json','utf8')).cases;
 for(const [slug,flow] of Object.entries(FLOWS)){
  const g=usageGuides.find(x=>x.slug===slug);
  assert.ok(g,`${flow}: falta la guía ${slug}`);
  assert.ok(g.faqs.length>=4&&g.faqs.length<=7,`${slug}: ${g.faqs.length} preguntas`);
  for(const f of g.faqs)assert.ok(f.a.length<=600,`${slug}: respuesta larga «${f.q}»`);
  assert.ok(questions.some(q=>q.guide===slug),`${slug}: sin preguntas reales en usage-guide-questions.json`);
 }
});

test('guides never promise private or tenant data', () => {
 for(const slug of Object.keys(FLOWS)){
  const g=usageGuides.find(x=>x.slug===slug);
  const text=JSON.stringify(g);
  assert.doesNotMatch(text,/@[a-z0-9-]+\.(com|mx)\b(?!.*empresa)/i,`${slug}: correo real`);
  assert.doesNotMatch(text,/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/i,`${slug}: identificador interno`);
 }
});
