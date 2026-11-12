import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';

function find(tree, predicate) {
  if (!tree || typeof tree !== 'object') return null;
  if (Array.isArray(tree)) return tree.map(child => find(child, predicate)).find(Boolean);
  return predicate(tree) ? tree : find(tree.props?.children, predicate);
}

// Real event closures with mocked hook scheduling and network. Replays actions
// before a React commit; no browser, account, or real authentication request.
function fixture(t, mode = 'login', next = '/inicio') {
  const slots = [], requests = [], pending = [], destinations = [];
  let cursor = 0, focused = 0;
  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
      return [slots[index], value => { slots[index] = typeof value === 'function' ? value(slots[index]) : value; }];
    },
    useRef(initial) { const index = cursor++; return slots[index] ??= {current: initial}; },
    useEffect() {}, Suspense: 'suspense',
  };
  const defer = kind => {
    requests.push(kind);
    return new Promise((resolve, reject) => pending.push({resolve, reject}));
  };
  t.mock.method(globalThis, 'fetch', () => defer('login'));
  const previousWindow = globalThis.window, previousDocument = globalThis.document;
  globalThis.window = {location: {origin: 'https://fixture.invalid'}};
  globalThis.document = {getElementById: () => ({focus() {focused++;}})};
  t.after(() => {
    if (previousWindow === undefined) delete globalThis.window; else globalThis.window = previousWindow;
    if (previousDocument === undefined) delete globalThis.document; else globalThis.document = previousDocument;
    pending.forEach(item => item.resolve({ok: false, error: {message: 'mock failure'}}));
  });
  const Component = loadTs('app/(public)/login/page.tsx', {
    react: hooks,
    '../../components/localization/client': ({children}) => children,
    '../../components/brand-logo': () => null,
    '../../components/localization/provider': {useLanguage: () => ({locale: 'es'})},
    '../../../lib/supabase': {createBrowserSupabase: () => ({auth: {
      signUp: () => defer('signup'), resetPasswordForEmail: () => defer('reset'),
    }})},
    'next/link': () => null,
    'next/navigation': {
      useRouter: () => ({push: destination => destinations.push(destination), refresh() {}}),
      useSearchParams: () => new URLSearchParams({modo: mode === 'signup' ? 'registro' : '', next}),
    },
  }).default;
  const Form = find(Component(), node => typeof node.type === 'function' && node.type.name === 'LoginForm').type;
  const render = () => { cursor = 0; return Form(); };
  const input = (id, value, checked) => find(render(), node => node.props?.id === id).props.onChange({target: {value, checked}});
  input('email', 'fixture@example.invalid'); input('password', 'fixture-only-value');
  if (mode === 'signup') {
    input('full_name', 'Fixture Person'); input('confirm_password', 'fixture-only-value');
    input('eligibility', '', true); input('legal', '', true);
  }
  const actions = () => {
    const tree = render();
    return {
      submit: () => find(tree, node => node.type === 'form').props.onSubmit({
        preventDefault() {}, currentTarget: {
          elements: {namedItem: () => ({validity: {valid: true}})},
          querySelector: () => ({focus() {focused++;}}),
        },
      }),
      reset: () => find(tree, node => node.type === 'button' && node.props.children === 'Olvidé mi contraseña').props.onClick(),
    };
  };
  return {requests, pending, destinations, actions, render, input, focused: () => focused};
}

test('login and recovery share a synchronous gate before render; errors permit an explicit retry', async t => {
  const x = fixture(t), a = x.actions();
  const first = a.submit(), duplicate = a.submit(), overlapping = a.reset();
  assert.deepEqual(x.requests, ['login']);
  await duplicate; await overlapping;
  assert.equal(find(x.render(), node => node.type === 'form').props['aria-busy'], true);
  x.pending[0].resolve({ok: false}); await first;
  assert.equal(find(x.render(), node => node.type === 'form').props['aria-busy'], false);
  const retry = x.actions().submit();
  assert.deepEqual(x.requests, ['login', 'login']);
  x.pending[1].reject(Error('mock network failure')); await retry;
  const recovery = x.actions().reset();
  const blockedSubmit = x.actions().submit(), blockedReset = x.actions().reset();
  assert.deepEqual(x.requests, ['login', 'login', 'reset']);
  await blockedSubmit; await blockedReset;
  x.pending[2].resolve({error: null}); await recovery;
});

test('signup sends once, releases after confirmation-required response and preserves consent validation', async t => {
  const x = fixture(t, 'signup');
  x.input('legal', '', false); await x.actions().submit();
  assert.deepEqual(x.requests, []); assert.equal(x.focused(), 1);
  x.input('legal', '', true);
  const a = x.actions(), first = a.submit(), duplicate = a.submit();
  assert.deepEqual(x.requests, ['signup']);
  await duplicate;
  x.pending[0].resolve({error: null, data: {session: null}}); await first;
  assert.ok(find(x.render(), node => node.props?.id === 'confirmation-title'));
});

test('recovery failure releases the gate and a successful login retains safe redirect handling', async t => {
  const x = fixture(t, 'login', 'https://untrusted.invalid'), a = x.actions();
  const recovery = a.reset(), duplicate = a.reset(), overlapping = a.submit();
  assert.deepEqual(x.requests, ['reset']);
  await duplicate; await overlapping;
  x.pending[0].reject(Error('mock network failure')); await recovery;
  const login = x.actions().submit(); x.pending[1].resolve({ok: true}); await login;
  assert.deepEqual(x.destinations, ['/inicio']);
});

test('missing email validation does not leave the shared gate claimed', async t => {
  const x = fixture(t); x.input('email', '');
  await x.actions().reset(); await x.actions().submit();
  assert.deepEqual(x.requests, []); assert.equal(x.focused(), 2);
  x.input('email', 'fixture@example.invalid');
  const retry = x.actions().submit(); assert.deepEqual(x.requests, ['login']);
  x.pending[0].resolve({ok: false}); await retry;
});
