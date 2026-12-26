#!/usr/bin/env node
/**
 * Enterprise 860 · bloque 12: revisión responsiva y de accesibilidad en navegador real.
 * Abre las guías públicas de los flujos del plan y el acceso en 360 px y 1280 px, verifica que no
 * haya desplazamiento horizontal y corre axe-core (WCAG 2.1 A/AA, impacto serio o crítico).
 *
 *   E860_BASE_URL=http://127.0.0.1:3999 E860_AXE=/ruta/axe-core/axe.min.js node scripts/enterprise-860-ux-browser-check.mjs
 */
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const base = process.env.E860_BASE_URL;
const axePath = process.env.E860_AXE;
if (!base || !axePath) { console.error('Faltan E860_BASE_URL y E860_AXE.'); process.exit(2); }
const axe = readFileSync(axePath, 'utf8');
const GUIDES = ['importar-invitaciones-masivas', 'bajas-masivas-de-licencias', 'cupo-de-licencias', 'recontratar-exempleados', 'personal-sin-correo',
  'presencia-multicentro', 'transferencias-de-personal', 'rotacion-de-personal', 'modo-sin-conexion', 'experiencia-pocket-o-clasico', 'usar-garciloga-pocket', 'asistencia-del-equipo'];
const PAGES = ['/login', '/guias', ...GUIDES.map(g => '/guias/' + g)];
const VIEWPORTS = [{ name: 'móvil 360', width: 360, height: 740 }, { name: 'escritorio 1280', width: 1280, height: 800 }];

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const results = [];
try {
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, locale: 'es-MX' });
    const page = await context.newPage();
    const origin = new URL(base).origin;
    await page.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
    for (const path of PAGES) {
      const res = await page.goto(base + path, { waitUntil: 'load', timeout: 60_000 });
      await page.waitForTimeout(300);
      const overflow = await page.evaluate(() => {
        const doc = document.documentElement;
        const wide = [...document.querySelectorAll('body *')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1 && getComputedStyle(el).position !== 'fixed'; })
          .filter(el => !el.closest('[class*="scroll"],[role="region"],pre,table'))
          .slice(0, 3).map(el => el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''));
        return { scroll: doc.scrollWidth - innerWidth, wide };
      });
      await page.addScriptTag({ content: axe });
      const violations = await page.evaluate(async () => {
        const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
        return r.violations.filter(v => v.impact === 'serious' || v.impact === 'critical').map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, sample: v.nodes[0]?.target?.join(' ') }));
      });
      results.push({ viewport: vp.name, path, status: res?.status(), horizontalOverflowPx: Math.max(0, overflow.scroll), wide: overflow.wide, violations });
    }
    await context.close();
  }
} finally { await browser.close(); }
const failed = results.filter(r => r.status !== 200 || r.horizontalOverflowPx > 1 || r.violations.length);
console.log(JSON.stringify({ checked: results.length, failed: failed.length, failures: failed }, null, 2));
process.exit(failed.length ? 1 : 0);
