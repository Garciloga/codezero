import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {loadTs} from './helpers/load-typescript.mjs';

function walk(tree, predicate) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(child => walk(child, predicate));
  return [...(predicate(tree) ? [tree] : []), ...walk(tree.props?.children, predicate)];
}
function fixture({failImports = false} = {}) {
  const slots = [], requested = [], pending = [], received = [];
  let cursor = 0;
  const capture = name => props => {received.push({name, props}); return React.createElement('span', {'data-tool': name});};
  const mocks = {
    react: {Suspense: React.Suspense, lazy: loader => React.lazy(() => {
      requested.push(loader); const promise = loader().then(module => ({default: module.default ?? module}));
      pending.push(promise); return promise;
    }), useState(initial) {const i = cursor++; if (!(i in slots)) slots[i] = initial;
      return [slots[i], value => {slots[i] = typeof value === 'function' ? value(slots[i]) : value;}];},
    useRef(initial) {const i = cursor++; return slots[i] ??= {current: initial};}, useEffect() {}},
    'next/link': ({children, prefetch, ...props}) => React.createElement('a', props, children),
    '../../lib/mobile-capabilities': {MOBILE_CAPABILITIES: []}, './mobile-video-recorder': capture('video'),
    './mobile-notices': capture('notices'), './private-mobile-notes': capture('notes'), './mobile-support-evidence': capture('support'),

  };
  if (failImports) for (const name of ['./mobile-notices', './mobile-support-evidence']) {
    Object.defineProperty(mocks, name, {get() {throw Error('fixture offline');}});
  }
  const Toolkit = loadTs('app/mobile/mobile-toolkit.tsx', mocks).default;
  const render = () => {cursor = 0; return Toolkit({accountId: 'account-a', supportRequestId: 'request-a'});};
  const disclosure = tree => walk(tree, node => node.type === 'details' && node.props.onToggle)[0];
  return {render, requested, pending, received, toggle(open) {disclosure(render()).props.onToggle({currentTarget: {open}});}};
}

test('closed Pocket tools request no lazy modules; opening gives feedback and preserves props', async () => {
  const x = fixture(); renderToStaticMarkup(x.render());
  assert.equal(x.requested.length, 0);
  x.toggle(true); const loading = renderToStaticMarkup(x.render());
  assert.equal(x.requested.length, 2);
  assert.equal((loading.match(/role="status">Cargando…/g) ?? []).length, 2);
  await Promise.all(x.pending); const ready = renderToStaticMarkup(x.render());
  for (const name of ['notices', 'notes', 'support']) assert.ok(ready.includes(`data-tool="${name}"`));
  assert.equal(x.received.find(item => item.name === 'notes').props.accountId, 'account-a');
  assert.equal(x.received.find(item => item.name === 'support').props.requestId, 'request-a');
});

test('closing unmounts optional tools as before; reopening reuses loaded modules and leaves video mounted', async () => {
  const x = fixture(); const initial = renderToStaticMarkup(x.render()); assert.ok(initial.includes('data-tool="video"'));
  x.toggle(true); renderToStaticMarkup(x.render()); await Promise.all(x.pending);
  x.toggle(false); const closed = renderToStaticMarkup(x.render());
  for (const name of ['notices', 'notes', 'support']) assert.ok(!closed.includes(`data-tool="${name}"`));
  assert.ok(closed.includes('data-tool="video"'));
  x.toggle(true); renderToStaticMarkup(x.render()); assert.equal(x.requested.length, 2);
});


test('failed optional module downloads keep notes and local video usable', async () => {
  const x = fixture({failImports: true}); x.toggle(true); renderToStaticMarkup(x.render());
  await Promise.all(x.pending); const html = renderToStaticMarkup(x.render());
  assert.equal((html.match(/No pudimos cargar esta herramienta/g) ?? []).length, 2);
  assert.ok(html.includes('data-tool="notes"')); assert.ok(html.includes('data-tool="video"'));
  assert.equal(x.received.find(item => item.name === 'notes').props.accountId, 'account-a');
});
