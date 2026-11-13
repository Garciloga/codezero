import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {loadTs} from './helpers/load-typescript.mjs';

const tick = () => new Promise(resolve => setImmediate(resolve));
const org = '11111111-1111-4111-8111-111111111111';
function nodes(tree, predicate) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(child => nodes(child, predicate));
  return [...(predicate(tree) ? [tree] : []), ...nodes(tree.props?.children, predicate)];
}
const text = tree => typeof tree === 'string' ? tree : Array.isArray(tree) ? tree.map(text).join('') : text(tree?.props?.children ?? '');
const button = (tree, label) => nodes(tree, n => n.type === 'button' && text(n).includes(label))[0];
function change(tree, label, value) {
  const field = nodes(tree, n => n.type === 'label' && text(n).startsWith(label))[0];
  assert.ok(field, label);
  nodes(field, n => ['input', 'select', 'textarea'].includes(n.type))[0].props.onChange({target: {value}});
}

/** Real TSX closures; hook commits and HTTP are simulated, no browser required. */
async function fixture(t, {delegations = false, view = 'self', canEdit = true, history = false} = {}) {
  const slots = [], effects = [], posts = [], pending = [], reads = [];
  const pendingHistory = [];
  let cursor = 0, mounted = false, prompts = 0, answer = 'Motivo válido para auditoría';
  const hooks = {
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial;
      return [slots[i], value => {slots[i] = typeof value === 'function' ? value(slots[i]) : value;}];
    },
    useRef(initial) {const i = cursor++; return slots[i] ??= {current: initial};},
    useCallback: fn => fn,
    useEffect: fn => {if (!mounted) effects.push(fn);},
  };
  const styles = new Proxy({}, {get: (_, key) => key === '__esModule' ? false : String(key)});
  const file = delegations ? 'manager-delegations.tsx' : 'workspace.tsx';
  const Component = loadTs(join(process.env.GARCILOGA_LEAVE_BASELINE_ROOT ?? '.', 'app/asistencia/ausencias', file), {
    react: hooks, './leave.module.css': styles, './manager-delegations': {LeaveManagerDelegations: () => null},
  })[delegations ? 'LeaveManagerDelegations' : 'LeaveWorkspace'];
  const previous = globalThis.window;
  globalThis.window = {prompt: () => {prompts++; return answer;}};
  t.after(() => {if (previous === undefined) delete globalThis.window; else globalThis.window = previous;
    for (const release of pending) release(503);
    for (const release of pendingHistory) release(503);});
  const policy = {id: 'policy-a', name: 'Vacaciones', category: 'VACATION_STATUTORY', jurisdiction_code: 'MX'};
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    assert.equal(options.credentials, 'same-origin'); assert.equal(options.cache, 'no-store');
    if (options.method === 'POST') {
      posts.push({url, body: JSON.parse(options.body)});
      return new Promise(resolve => pending.push((status = 200) => resolve(Response.json({
        requestId: 'request-a', reservationId: 'future-a', canSubmitNow: true, canQueueFuture: true,
        calendarDays: 2, netDeductibleUnits: 2, projectedAvailableUnits: 10, projectedSufficient: true,
        projectionOnly: false, excludedDates: [],
      }, {status}))));
    }
    reads.push(url);
    const path = url.split('?')[0];
    if(history&&path==='/api/v1/leave/requests'){
      const cursor=new URL(url,'https://fixture.invalid').searchParams.get('cursor');
      const result={requests:Array.from({length:100},(_,n)=>({id:'history-'+(n+(cursor?100:0)),policy_id:'policy-a',
        start_date:'2026-12-01',end_date:'2026-12-02',status:'PENDING_APPROVAL',net_deductible_units:2})),nextCursor:cursor?null:'fixture-next-page'};
      if(cursor)return new Promise(resolve=>pendingHistory.push((status,malformed=false)=>resolve(Response.json(malformed?{}:status===200?result:{error:'LEAVE_READ_FAILED'},{status}))));
      return Response.json(result);
    }
    const data = {
      '/api/v1/leave/policies': {policies: [policy]},
      '/api/v1/leave/balance': {policies: {'policy-a': {availableUnits: 10, buckets: []}}},
      '/api/v1/leave/requests': {requests: [{id: 'request-a', policy_id: 'policy-a', status: 'PENDING_APPROVAL', start_date: '2026-12-01', end_date: '2026-12-02', net_deductible_units: 2}]},
      '/api/v1/leave/future': {reservations: [{id: 'future-a', policy_id: 'policy-a', status: 'WAITING_ACCRUAL', projected_grant_date: '2020-01-01'}]},
      '/api/v1/leave/team-requests': {requests: [{id: 'request-a', status: 'PENDING_APPROVAL', approvalStage: 1}]},
      '/api/v1/leave/delegations': {actorId: 'manager-a', isAdmin: false, candidates: [{user_id: 'manager-a', display_name: 'Responsable'}, {user_id: 'manager-b', display_name: 'Delegado'}],
        delegations: [{id: 'delegation-a', delegatorId: 'manager-a', delegateId: 'manager-b', delegateName: 'Delegado', startsAt: '2026-12-01T12:00:00Z', endsAt: '2026-12-02T12:00:00Z', revoked: false, expired: false}]},
    }[path];
    assert.ok(data, path); return Response.json(data);
  });
  const render = () => {cursor = 0; const tree = Component({organizationId: org, isManager: true, canEdit, view}); mounted = true; return tree;};
  render(); for (const effect of effects) effect(); await tick(); await tick();
  return {render, posts, reads, answer: value => {answer = value;},
    release: (index, status) => pending[index](status), promptCount: () => prompts,
    releaseHistory: (index,status=200,malformed=false)=>pendingHistory[index](status,malformed)};
}

async function preview(x) {
  const tree = x.render(); change(tree, 'Desde', '2026-12-01'); change(tree, 'Hasta', '2026-12-02');
  button(x.render(), 'Simular').props.onClick(); x.release(0); await tick(); await tick();
}

for (const [label, endpoint, view] of [
  ['Enviar solicitud', '/api/v1/leave/requests', 'self'],
  ['Registrar intención', '/api/v1/leave/future', 'self'],
  ['Convertir en solicitud', '/api/v1/leave/future/future-a/convert', 'self'],
  ['Cancelar intención', '/api/v1/leave/future/future-a/cancel', 'self'],
  ['Cancelar', '/api/v1/leave/requests/request-a/cancel', 'self'],
  ['Aprobar', '/api/v1/leave/requests/request-a/decision', 'approvals'],
  ['Rechazar', '/api/v1/leave/requests/request-a/decision', 'approvals'],
]) test(`${label}: first activation sends once, blocks other actions, then permits retry`, async t => {
  const x = await fixture(t, {view});
  if (label === 'Enviar solicitud' || label === 'Registrar intención') await preview(x);
  const before = x.posts.length, reads = x.reads.length, tree = x.render();
  const action = button(tree, label); assert.ok(action); assert.equal(action.props.disabled, false);
  action.props.onClick(); action.props.onClick();
  assert.equal(x.posts.length, before + 1);
  const other = nodes(tree, n => n.type === 'button' && n !== action && !n.props.disabled)[0];
  if (other) other.props.onClick();
  assert.equal(x.posts.length, before + 1); assert.equal(x.posts[before].url, endpoint);
  assert.equal(x.posts[before].body.organizationId, org);
  assert.equal(x.render().props['aria-busy'], true);
  const prompted = ['Cancelar', 'Cancelar intención', 'Rechazar'].includes(label);
  assert.equal(x.promptCount(), prompted ? 1 : 0);
  x.release(before, 409); await tick(); await tick();
  assert.equal(x.reads.length, reads); assert.equal(x.render().props['aria-busy'], false);
  const retry = button(x.render(), label); assert.equal(retry.props.disabled, false);
  retry.props.onClick(); assert.equal(x.posts.length, before + 2);
  x.release(before + 1); await tick(); await tick();
  assert.equal(x.reads.length, reads + (view === 'self' ? 4 : 1));
  if (endpoint.endsWith('/decision')) assert.equal(x.posts[before].body.decision, label === 'Aprobar' ? 'APPROVED' : 'REJECTED');
});

test('preview is protected too; invalid input and declined prompts do not retain a lock', async t => {
  const x = await fixture(t);
  await button(x.render(), 'Simular').props.onClick(); assert.equal(x.posts.length, 0);
  change(x.render(), 'Desde', '2026-12-01'); change(x.render(), 'Hasta', '2026-12-02');
  const simulate = button(x.render(), 'Simular'); simulate.props.onClick(); simulate.props.onClick();
  assert.equal(x.posts.length, 1); x.release(0); await tick(); await tick();
  x.answer(null); button(x.render(), 'Cancelar intención').props.onClick(); assert.equal(x.posts.length, 1);
  x.answer('Motivo válido'); button(x.render(), 'Cancelar intención').props.onClick(); assert.equal(x.posts.length, 2);
  x.release(1); await tick(); await tick();
});

for (const label of ['Registrar delegación', 'Revocar']) test(`${label}: one mutation and one refresh per activation; errors unlock retry`, async t => {
  const x = await fixture(t, {delegations: true});
  change(x.render(), 'Persona delegada', 'manager-b');
  change(x.render(), 'Comienza', '2026-12-01T12:00'); change(x.render(), 'Termina', '2026-12-02T12:00');
  change(x.render(), 'Motivo', 'Ausencia temporal del responsable');
  const action = button(x.render(), label); assert.equal(action.props.disabled, false);
  action.props.onClick(); action.props.onClick();
  assert.equal(x.posts.length, 1);
  button(x.render(), label === 'Revocar' ? 'Registrar delegación' : 'Revocar').props.onClick();
  assert.equal(x.posts.length, 1); assert.equal(x.render().props['aria-busy'], true);
  assert.equal(x.posts[0].body.organizationId, org);
  assert.equal(x.posts[0].url, '/api/v1/leave/delegations' + (label === 'Revocar' ? '/revoke' : ''));
  assert.equal(x.promptCount(), label === 'Revocar' ? 1 : 0);
  x.release(0, 409); await tick(); await tick(); assert.equal(x.reads.length, 1);
  button(x.render(), label).props.onClick(); assert.equal(x.posts.length, 2);
  x.release(1); await tick(); await tick(); assert.equal(x.reads.length, 2);
  if (label === 'Registrar delegación') assert.equal(x.posts[0].body.delegatorId, 'manager-a');
});

for (const view of ['self', 'approvals']) test(`read-only ${view} view exposes no mutation controls`, async t => {
  const x = await fixture(t, {canEdit: false, view});
  assert.equal(nodes(x.render(), n => n.type === 'button').length, 0);
  assert.equal(x.posts.length, 0);
});

const historyRows = tree => {
  const section = nodes(tree, n => n.type === 'section' && n.props['aria-labelledby'] === 'leave-requests-title')[0];
  return nodes(section, n => n.type === 'article');
};
test('history pagination keeps only one page, blocks repeated pre-commit reads/mutations and supports returning to recent requests', async t => {
  const x = await fixture(t, {history: true}), tree = x.render();
  const older = button(tree, 'Cargar solicitudes anteriores'), cancel = button(tree, 'Cancelar');
  older.props.onClick(); older.props.onClick(); cancel.props.onClick();
  assert.equal(x.reads.filter(url => url.includes('/leave/requests')).length, 2);
  assert.equal(x.posts.length, 0); assert.equal(x.promptCount(), 0);
  assert.equal(x.render().props['aria-busy'], true);
  x.releaseHistory(0); await tick(); await tick();
  assert.equal(historyRows(x.render()).length, 100); assert.equal(historyRows(x.render())[0].key, 'history-100');
  assert.equal(button(x.render(), 'Cargar solicitudes anteriores'), undefined);
  button(x.render(), 'Solicitudes más recientes').props.onClick(); await tick(); await tick();
  assert.equal(historyRows(x.render()).length, 100); assert.equal(historyRows(x.render())[0].key, 'history-0');
  assert.equal(x.reads.length, 6); // Four initial reads plus one for each history page.
});

test('failed history reads preserve the visible page and cursor for an explicit retry', async t => {
  const x = await fixture(t, {history: true}); button(x.render(), 'Cargar solicitudes anteriores').props.onClick();
  const firstURL = x.reads.at(-1); x.releaseHistory(0, 503); await tick(); await tick();
  assert.equal(historyRows(x.render())[0].key, 'history-0');
  assert.ok(text(x.render()).includes('LEAVE_READ_FAILED'));
  assert.equal(button(x.render(), 'Solicitudes más recientes'), undefined);
  button(x.render(), 'Cargar solicitudes anteriores').props.onClick(); assert.equal(x.reads.at(-1), firstURL);
  x.releaseHistory(1,200,true); await tick(); await tick();
  assert.equal(historyRows(x.render())[0].key, 'history-0');
  assert.ok(text(x.render()).includes('No fue posible consultar las solicitudes anteriores'));
  button(x.render(), 'Cargar solicitudes anteriores').props.onClick(); assert.equal(x.reads.at(-1), firstURL);
  x.releaseHistory(2); await tick(); await tick(); assert.equal(historyRows(x.render())[0].key, 'history-100');
});

test('read-only history may paginate without mutation controls', async t => {
  const x = await fixture(t, {history: true, canEdit: false});
  assert.equal(nodes(x.render(), n => n.type === 'button').length, 1);
  button(x.render(), 'Cargar solicitudes anteriores').props.onClick(); x.releaseHistory(0); await tick(); await tick();
  assert.equal(x.posts.length, 0); assert.equal(button(x.render(), 'Cancelar'), undefined);
});

test('approvals retain their dedicated request and never load personal history pages', async t => {
  const x = await fixture(t, {history: true, canEdit: false, view: 'approvals'});
  assert.equal(x.reads.length, 1); assert.ok(x.reads[0].includes('/leave/team-requests?'));
  assert.equal(button(x.render(), 'Cargar solicitudes anteriores'), undefined); assert.equal(x.posts.length, 0);
});
