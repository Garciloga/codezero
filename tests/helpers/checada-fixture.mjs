import {loadTs} from './load-typescript.mjs';
export const clockOrg = '00000000-0000-4000-8000-000000000101';
export const clockUser = '00000000-0000-4000-8000-000000000001';
export const clockKey = `tt-queue:v2:${clockOrg}:${clockUser}`;
export const tick = () => new Promise(resolve => setImmediate(resolve));
export function findClockNode(tree, predicate) {
  if (!tree || typeof tree !== 'object') return null;
  if (Array.isArray(tree)) return tree.map(child => findClockNode(child, predicate)).find(Boolean);
  return predicate(tree) ? tree : findClockNode(tree.props?.children, predicate);
}
export function clockText(tree) {
  if (typeof tree === 'string' || typeof tree === 'number') return String(tree);
  if (Array.isArray(tree)) return tree.map(clockText).join('');
  return tree && typeof tree === 'object' ? clockText(tree.props?.children) : '';
}

/** Real component/event closures; mocked hooks, storage, geolocation, HTTP and
 * timers. No browser, account or real attendance operation. */
export async function checadaFixture(t, {componentFile = 'app/asistencia/checada.tsx', compact = true,
  initial = [], entries = {}, online = true, blocked = false} = {}) {
  const slots = [], effects = [], cleanups = [], listeners = new Map(), posts = [], pending = [], geos = [];
  t.after(() => {for (const cleanup of cleanups) cleanup(); for (const item of pending) item.resolve(Response.json({}, {status: 503}));});
  const storage = new Map(Object.entries(entries));
  if (initial.length) storage.set(clockKey, JSON.stringify(initial));
  let cursor = 0, mounted = false, geoReads = 0, uuidCalls = 0;
  const nav = {onLine: online, geolocation: {getCurrentPosition(resolve) {geoReads++; geos.push(resolve);}}};
  const hooks = {
    useState(initialValue) {const index = cursor++; if (!(index in slots)) slots[index] = typeof initialValue === 'function' ? initialValue() : initialValue;
      return [slots[index], value => {slots[index] = typeof value === 'function' ? value(slots[index]) : value;}];},
    useRef(initialValue) {const index = cursor++; return slots[index] ??= {current: initialValue};},
    useCallback: fn => fn, useEffect: fn => {if (!mounted) effects.push(fn);},
  };
  const globals = {
    navigator: nav,
    window: {location: {search: '?presenceToken=fixture-qr'}, addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name)},
    localStorage: {getItem: key => storage.get(key) ?? null, setItem(key, value) {if (blocked) throw Error('QuotaExceededError'); storage.set(key, value);}},
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, {value, configurable: true, writable: true});
    t.after(() => {if (previous) Object.defineProperty(globalThis, key, previous); else delete globalThis[key];});
  }
  t.mock.method(globalThis, 'setInterval', () => 1); t.mock.method(globalThis, 'clearInterval', () => {});
  t.mock.method(crypto, 'randomUUID', () => `00000000-0000-4000-8000-${String(++uuidCalls).padStart(12, '0')}`);
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    if (url === '/api/v1/punches') {
      posts.push(JSON.parse(options.body));
      return new Promise((resolve, reject) => pending.push({resolve, reject}));
    }
    if (url.startsWith('/api/v1/presence/settings')) return Response.json({enabled: true});
    if (url.startsWith('/api/v1/employees/me/shift-status')) {
      return Response.json({state: 'OUT_OF_SHIFT', timerSeconds: 0, workedMinutesSoFar: 0, alerts: [], shift: null, rules: {breaks: []}});
    }
    throw Error('Unexpected fixture URL');
  });
  const Component = loadTs(componentFile, {
    react: hooks, 'next/link': () => null, '../components/line-icon': () => null,
    './api': loadTs('app/asistencia/api.ts'), './asistencia.module.css': {},
    '../../lib/time-tracking/offline-queue': loadTs('lib/time-tracking/offline-queue.ts'),
  }).Checada;
  const render = () => {cursor = 0; const tree = Component({organizationId: clockOrg, userId: clockUser, compact}); mounted = true; return tree;};
  render(); for (const effect of effects) {const cleanup = effect(); if (typeof cleanup === 'function') cleanups.push(cleanup);}
  await tick(); await tick();
  return {posts, storage, nav, render, pending, geoReads: () => geoReads, uuidCalls: () => uuidCalls,
    blockStorage: value => {blocked = value;}, online: () => listeners.get('online')?.(),
    releaseGeo: (index = 0) => geos[index]({coords: {latitude: 19, longitude: -99, accuracy: 4}}),
    button: label => findClockNode(render(), node => node.type === 'button' && node.props.children === label),
    respond(index, {status = 200, presence = 'VERIFIED', results, error} = {}) {
      pending[index].resolve(Response.json({error, results: results ?? posts[index].punches.map(p => ({clientPunchId: p.clientPunchId, status: 'ACCEPTED', presence}))}, {status}));
    },
  };
}
