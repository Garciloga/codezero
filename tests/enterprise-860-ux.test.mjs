/** Enterprise 860 · bloque 12: accesibilidad y acciones masivas en las pantallas del plan (revisión estática; la de navegador está en scripts/enterprise-860-ux-browser-check.mjs). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SCREENS = ['app/asistencia/personal-sin-correo/board.tsx', 'app/asistencia/presencia-multicentro/policy-editor.tsx', 'app/asistencia/quiosco/kiosk-pad.tsx',
  'app/asistencia/transferencias/transfer-board.tsx', 'app/offline/recuperar-marcas/recovery-device.tsx', 'app/teams/[organizationId]/licenses/bulk-departures.tsx',
  'app/teams/[organizationId]/licenses/page.tsx', 'app/teams/[organizationId]/recontratacion/page.tsx', 'app/teams/[organizationId]/rotacion/page.tsx',
  'app/asistencia/equipo/offline-recovery-inbox.tsx', 'app/components/enterprise/team-import.tsx', 'app/mobile/pocket-modules.tsx'];
const read = f => readFileSync(f, 'utf8');

test('every native form control has an accessible name', () => {
  for (const f of SCREENS) {
    const s = read(f);
    for (const m of s.matchAll(/<(input|select|textarea)\b([^>]*?)\/?>/gs)) {
      if (/type="hidden"/.test(m[2])) continue;
      const wrapped = s.lastIndexOf('<label', m.index) > s.lastIndexOf('</label>', m.index);
      const id = /\bid=\{?"?([\w]+)/.exec(m[2])?.[1];
      const linked = id && new RegExp(`htmlFor=\\{?"?${id}\\b`).test(s);
      assert.ok(wrapped || linked || /aria-label|aria-labelledby/.test(m[2]), `${f}: ${m[0].slice(0, 70)}`);
    }
  }
});

test('result messages are announced; errors as alerts', () => {
  for (const f of SCREENS) {
    const s = read(f);
    if (/\{msg && <p role="status"/.test(s) && !/role=\{msg\.ok/.test(s)) assert.fail(`${f}: errores anunciados como status`);
    if (/setMsg\(/.test(s)) assert.match(s, /role=\{msg\.ok \? "status" : "alert"\}|role="alert"|aria-live/, f);
  }
});

test('data tables scroll inside a labelled region on narrow screens', () => {
  for (const f of SCREENS) {
    const s = read(f);
    for (const m of s.matchAll(/<table\b/g)) {
      const before = s.slice(Math.max(0, m.index - 400), m.index);
      assert.match(before, /role="region"[^>]*aria-label|aria-label[^>]*role="region"|className=\{?["'`]?[^"'`]*(scroll|tableWrap|table-wrap)/, `${f}: tabla sin región desplazable`);
    }
  }
});

test('bulk actions: transfers can select the visible people and clear the selection', () => {
  const s = read('app/asistencia/transferencias/transfer-board.tsx');
  assert.match(s, />Seleccionar visibles</);
  assert.match(s, />Quitar selección</);
  assert.match(s, /n\.size >= MAX_TRANSFER_BATCH\) break/, 'never exceeds the batch limit');
  assert.match(read('app/teams/[organizationId]/licenses/bulk-departures.tsx'), /role="alert"/);
  assert.match(read('app/components/enterprise/team-import.tsx'), /Descargar errores en Excel/);
});

test('brand on access screens uses an allowed accessible name', () => {
  for (const f of ['app/(public)/login/page.tsx', 'app/reset-password/page.tsx'])
    assert.match(read(f), /className="access-brand" role="img" aria-label="Garciloga"/, f);
});
