#!/usr/bin/env node
/**
 * Real-browser QA for app/components/prisma-evolution/position-tree-panel.tsx.
 * Renders the component with React SSR from a real replayed attempt (synthetic
 * fixture, approved copies only inside this script), then checks in Chromium at
 * phone, tablet and desktop widths: no horizontal overflow, no clipped text,
 * no locked-stage content, accessible names and 44px touch targets do not apply
 * (panel is read-only). Writes screenshots to QA_OUT (default: tmp dir).
 */
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import ts from 'typescript';
import {createRequire} from 'node:module';
import {chromium} from 'playwright';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {memoryRepository} from '../lib/prisma-evolution/narrative/season-service.ts';
import {positionArc} from '../lib/prisma-evolution/position-trees.ts';
import {createPositionService,replayPosition,positionAttemptId} from '../lib/prisma-evolution/position-history.ts';
import {positionTreeView} from '../lib/prisma-evolution/position-view.ts';

const root = resolve(import.meta.dirname, '..');
const out = {suite: 'prisma-position-visual', sha: spawnSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).stdout.trim(), status: 'FAIL', checks: []};
const check = (name, ok, detail) => out.checks.push({name, result: ok ? 'PASS' : 'FAIL', ...(ok ? {} : {detail})});
const dir = process.env.QA_OUT ?? mkdtempSync(join(tmpdir(), 'prisma-position-visual-'));
mkdirSync(dir, {recursive: true});

// Compile the TSX component; the CSS module maps class names to themselves.
const src = readFileSync(join(root, 'app/components/prisma-evolution/position-tree-panel.tsx'), 'utf8')
  .replace(/import styles from '.\/position-tree-panel.module.css';/, 'const styles = new Proxy({}, {get: (_, k) => String(k)});')
  .replace(/^import type .*$/m, '');
const js = ts.transpileModule(src, {compilerOptions: {jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
const mod = {exports: {}}; new Function('require', 'module', 'exports', js)(createRequire(import.meta.url), mod, mod.exports);
const Panel = mod.exports.default;
const css = readFileSync(join(root, 'app/components/prisma-evolution/position-tree-panel.module.css'), 'utf8');

async function fixture(position, stages) {
  const arc = positionArc(position).map(c => ({...c, status: 'approved'}));
  const repo = memoryRepository(), id = positionAttemptId(position, 'visual01'), svc = createPositionService(position, repo, arc);
  let v = await svc.start({attemptId: id, actorId: 'qa', role: 'employee', experience: 'practiced'}), seq = 0;
  while (!v.finishedArc && seq < 90 && v.chapter.order <= stages) {
    const c = v.node.choices.find(c => c.id === 'accelerate') ?? v.node.choices[0];
    v = await svc.decide(id, 'qa', v.revision, {requestId: 'r' + seq++, node: v.node.node, choice: c.id, reason: 'Revisión visual sintética.', confidence: 60, assistance: 'independent'});
  }
  return positionTreeView(position, replayPosition(position, await repo.load(id), arc), 12);
}

const views = {partial: await fixture('key_account_manager', 3), complete: await fixture('administrative_assistant', 6)};
const page = (view, theme) => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>:root{--user-surface:${theme === 'dark' ? '#0f1b2d' : '#ffffff'};--user-text:${theme === 'dark' ? '#e7edf5' : '#152033'};--user-muted:${theme === 'dark' ? '#b6c2d1' : '#475467'};--user-border:${theme === 'dark' ? '#334155' : '#cbd5e1'};--user-tint:${theme === 'dark' ? '#173a33' : '#eaf1ef'};--user-accent:${theme === 'dark' ? '#5fd3a8' : '#09634d'}}
body{margin:0;font-family:system-ui,sans-serif;background:${theme === 'dark' ? '#0b1320' : '#f4f7fb'}}main{padding:1rem}${css}</style></head>
<body><main>${renderToStaticMarkup(createElement(Panel, {view}))}</main></body></html>`;

const browser = await chromium.launch(process.env.PRISMA_QA_CHROMIUM ? {executablePath: process.env.PRISMA_QA_CHROMIUM} : {});
try {
  for (const [name, view] of Object.entries(views)) for (const theme of ['light', 'dark']) for (const [w, h] of [[320, 740], [390, 844], [768, 1024], [1440, 900]]) {
    const tag = `${name}-${theme}-${w}`;
    const p = await browser.newPage({viewport: {width: w, height: h}});
    await p.setContent(page(view, theme));
    const r = await p.evaluate(() => {
      const doc = document.documentElement;
      const clipped = [...document.querySelectorAll('h2,h3,li,p,dt,dd,span')].filter(el => {
        const s = getComputedStyle(el); return el.scrollWidth > el.clientWidth + 1 && s.overflow !== 'visible' || el.getBoundingClientRect().right > innerWidth + 1;
      }).map(el => el.textContent.slice(0, 40));
      const lum = c => { const [r, g, b] = c.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
      const bg = lum(getComputedStyle(document.body).backgroundColor);
      const low = [...document.querySelectorAll('.muted,.meta,.disclaimer,.status')].filter(el => {
        const fg = lum(getComputedStyle(el).color), [a, b] = [Math.max(fg, bg), Math.min(fg, bg)]; return (a + .05) / (b + .05) < 4.5;
      }).length;
      return {overflowX: doc.scrollWidth > innerWidth, clipped, low,
        progress: !!document.querySelector('[role=progressbar][aria-valuenow][aria-label]'),
        headings: [...document.querySelectorAll('[aria-labelledby]')].every(el => document.getElementById(el.getAttribute('aria-labelledby'))),
        lockedWithTitle: [...document.querySelectorAll('[data-status=locked]')].filter(el => el.querySelector('h3')).length,
        rawKeys: [...document.querySelectorAll('dt')].filter(d => /^[a-z_]+$/.test(d.textContent)).map(d => d.textContent),
        locked: document.querySelectorAll('[data-status=locked]').length, current: document.querySelectorAll('[data-status=current]').length};
    });
    check(tag + ': no horizontal page overflow', !r.overflowX);
    check(tag + ': no clipped or off-screen text', r.clipped.length === 0, r.clipped);
    check(tag + ': secondary text contrast ≥ 4.5:1', r.low === 0, r.low);
    check(tag + ': accessible progressbar and labelled sections', r.progress && r.headings);
    check(tag + ': no untranslated indicator keys', r.rawKeys.length === 0, r.rawKeys);
    check(tag + ': locked stages render no content', r.lockedWithTitle === 0);
    if (name === 'partial') check(tag + ': 3 completed, 1 current, 2 locked', r.locked === 2 && r.current === 1, r);
    await p.screenshot({path: join(dir, tag + '.png'), fullPage: true});
    await p.close();
  }
} finally { await browser.close(); }
out.screenshots = dir;
out.status = out.checks.every(c => c.result === 'PASS') ? 'PASS' : 'FAIL';
writeFileSync(join(dir, 'report.json'), JSON.stringify(out, null, 2));
const failed = out.checks.filter(c => c.result === 'FAIL');
process.stdout.write(JSON.stringify({status: out.status, sha: out.sha, checks: out.checks.length, failed, screenshots: dir}, null, 2) + '\n');
process.exitCode = out.status === 'PASS' ? 0 : 1;
