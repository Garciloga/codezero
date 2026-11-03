// Actual React component, HTTP transport fixture. SQL and route/session checks run separately.
import { build } from 'esbuild';
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';
const output = resolve('reports/talent-hiring');
await mkdir(output, { recursive: true });
const out = resolve('.next/talent-hiring-browser');
await mkdir(out, { recursive: true });
const fixture = {
  vacancyId: 'vacancy',
  clientId: 'client',
  title: 'Customer Success Manager',
  status: 'open',
  version: 1,
  cancelled: false,
  exportAllowed: true,
  canPlace: true,
  role: 'staff',
  approvers: ['approver'],
  events: [],
  candidates: [
    {
      applicationId: 'application',
      stage: 'offer',
      lists: ['terna'],
      profile: {
        name: 'Ana · perfil autorizado',
        summary: 'Gestión de cuentas y adopción de clientes.',
        competencies: [
          { name: 'Gestión de cuentas', score: 88 },
          { name: 'Comunicación', score: 92 },
        ],
        evidence: [
          {
            title: 'Simulación de renovación',
            kind: 'roleplay',
            summary: 'Resumen autorizado por el equipo evaluador.',
          },
        ],
      },
      offers: [
        {
          id: 'offer',
          status: 'sent',
          salary_cents: 3500000,
          currency: 'MXN',
          start_date: '2026-12-01',
        },
      ],
      interviews: [],
      placements: [],
      warranties: [],
    },
  ],
};
await build({
  stdin: {
    contents: `import React from 'react';import {createRoot} from 'react-dom/client';import Portal from './app/talent/hiring/[organizationId]/[clientId]/[vacancyId]/portal.tsx';createRoot(document.getElementById('root')).render(<Portal initial={${JSON.stringify(fixture)}} endpoint="/api/fixture" back="/vacancies"/>);`,
    resolveDir: process.cwd(),
    loader: 'tsx',
  },
  plugins: [
    {
      name: 'link-fixture',
      setup(b) {
        b.onResolve({ filter: /^next\/link$/ }, () => ({
          path: 'link',
          namespace: 'fixture',
        }));
        b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({
          contents:
            "import React from 'react';export default function Link({href,children,...rest}){return React.createElement('a',{href,...rest},children)}",
          resolveDir: process.cwd(),
        }));
      },
    },
  ],
  bundle: true,
  outfile: join(out, 'portal.js'),
  format: 'esm',
  jsx: 'automatic',
  loader: { '.css': 'local-css' },
});
const html =
  '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/portal.css"><style>body{margin:0}</style><div id="root"></div><script type="module" src="/portal.js"></script></html>';
const server = createServer(async (req, res) => {
  const file =
    req.url === '/portal.js'
      ? 'portal.js'
      : req.url === '/portal.css'
        ? 'portal.css'
        : null;
  res.setHeader(
    'Content-Type',
    file?.endsWith('.js') ? 'text/javascript' : file ? 'text/css' : 'text/html',
  );
  res.end(file ? await readFile(join(out, file)) : html);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
let browser;
const results = [];
try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {}),
  });
  for (const width of [390, 768, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 1000 },
      locale: 'es-MX',
    });
    const page = await context.newPage();
    const errors = [],
      writes = [];
    const data = structuredClone(fixture);
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    await page.route('**/api/fixture*', async (route) => {
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON();
        writes.push(body);
        data.version++;
        data.events.push({
          id: String(data.version),
          kind: body.action,
          actor: 'recruiter',
          applicationId: 'application',
          payload: body,
          at: new Date().toISOString(),
          version: data.version,
        });
        if (body.action === 'interview')
          data.candidates[0].interviews.push({
            id: 'interview',
            status: 'scheduled',
            scheduled_at: body.scheduledAt,
          });
        if (body.action === 'cancel_interview')
          data.candidates[0].interviews[0].status = 'cancelled';
        if (body.action === 'accept_offer')
          data.candidates[0].offers[0].status = 'accepted';
        if (body.action === 'placement')
          data.candidates[0].placements.push({
            id: 'placement',
            start_date: body.startDate,
            status: 'active',
          });
        await route.fulfill({ json: { version: data.version } });
      } else await route.fulfill({ json: data });
    });
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page
      .getByRole('heading', { name: 'Hiring Committee', exact: true })
      .waitFor();
    await page
      .getByLabel('Detalle', { exact: true })
      .fill('Compartir una entrevista final');
    await page
      .getByRole('button', { name: 'Guardar comentario', exact: true })
      .click();
    await page
      .getByRole('status')
      .filter({ hasText: 'Cambio guardado.' })
      .waitFor();
    await page
      .locator('select:has(option[value=comment])')
      .selectOption('shortlist');
    await page.getByLabel('Detalle', { exact: true }).fill('Finalista');
    await page
      .getByRole('button', { name: 'Guardar añadir a shortlist', exact: true })
      .click();
    await page.waitForFunction(
      () =>
        document.querySelector('[role=status]')?.textContent ===
        'Cambio guardado.',
    );
    await page
      .locator('select:has(option[value=comment])')
      .selectOption('interview');
    await page.getByLabel('Fecha y hora local').fill('2099-01-01T12:00');
    await page
      .getByRole('button', {
        name: 'Guardar programar entrevista',
        exact: true,
      })
      .click();
    await page
      .getByRole('button', { name: 'Cancelar entrevista', exact: true })
      .click();
    await page
      .getByLabel('Referencia de confirmación')
      .fill('signed/fixture/1');
    await page
      .getByRole('button', { name: 'Registrar respuesta', exact: true })
      .click();
    await page.waitForFunction(() =>
      document.body.textContent.includes('Aceptada'),
    );
    await page
      .locator('select:has(option[value=comment])')
      .selectOption('placement');
    await page
      .getByLabel('Fecha de inicio', { exact: true })
      .fill('2026-11-03');
    await page
      .getByLabel('Honorario contractual', { exact: true })
      .fill('75600');
    await page
      .getByRole('button', {
        name: 'Guardar registrar contratación efectiva',
        exact: true,
      })
      .click();
    await page
      .getByRole('button', { name: 'Verificar y activar garantía' })
      .waitFor();
    assert.deepEqual(
      writes.map((w) => w.action),
      [
        'comment',
        'shortlist',
        'interview',
        'cancel_interview',
        'accept_offer',
        'placement',
      ],
    );
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      ),
      false,
    );
    assert.deepEqual(errors, []);
    await page.screenshot({
      path: join(output, `portal-${width}.png`),
      fullPage: true,
    });
    results.push({
      width,
      actions: writes.map((w) => w.action),
      overflow: false,
      errors,
    });
    await context.close();
  }
  await writeFile(
    join(output, 'browser-results.json'),
    JSON.stringify(
      { scope: 'Real React, mocked HTTP; not authenticated E2E', results },
      null,
      2,
    ),
  );
  console.log(JSON.stringify(results));
} finally {
  await browser?.close();
  await new Promise((r) => server.close(r));
}
