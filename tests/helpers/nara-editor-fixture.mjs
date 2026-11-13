import {loadTs} from './load-typescript.mjs';
import {findAll, tick} from './nara-career-chat-fixture.mjs';
export {findAll, tick};
export const target = {provider: 'buffer', channel: 'linkedin', accountId: 'fixture-account',
  accountIdentity: 'linkedin:fixture', label: 'Synthetic destination'};
export const targetKey = JSON.stringify([target.provider, target.channel, target.accountId]);
export const futureISO = () => new Date(Math.floor((Date.now() + 172800000) / 60000) * 60000).toISOString();
const localDate = iso => {const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0,16);};

/** Executes the actual editor and event closures with deferred HTTP/refresh. */
export function naraEditorFixture({file = 'app/components/nara-publication-editor.tsx', editing = false,
  dueAt = futureISO(), targets = [target], holdRefresh = false} = {}) {
  const slots = [], requests = [], pending = [];
  let cursor = 0, refreshes = 0, cancellations = 0, refreshError = false, releaseRefresh;
  const refresh = new Promise(resolve => {releaseRefresh = resolve;});
  const hooks = {
    useState(initial) {const i = cursor++; if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial;
      return [slots[i], value => {slots[i] = typeof value === 'function' ? value(slots[i]) : value;}];},
    useRef(initial) {const i = cursor++; return slots[i] ??= {current: initial};},
    useMemo: fn => fn(),
  };
  const initial = editing ? {id: '11111111-1111-4111-8111-111111111111', provider: target.provider,
    channel: target.channel, account_id: target.accountId, revision: 7, status: 'approved',
    locale: 'en', preview_text: 'Synthetic draft', due_at: dueAt} : null;
  const props = {targets, initial, onSaved: async () => {
    refreshes++; if (refreshError) throw Error('Synthetic refresh failure'); if (holdRefresh) await refresh;
  }, onCancel: () => {cancellations++;}};
  const Component = loadTs(file, {react: hooks}).default;
  const previousFetch = globalThis.fetch;
  globalThis.fetch = (url, options) => {
    requests.push({url, method: options.method, credentials: options.credentials, headers: options.headers, body: JSON.parse(options.body)});
    return new Promise((resolve, reject) => pending.push({resolve, reject}));
  };
  const render = () => {cursor = 0; return Component(props);};
  const inputText = value => findAll(render(), n => n.type === 'textarea')[0].props.onChange({target: {value}});
  const inputDate = value => findAll(render(), n => n.type === 'input' && n.props.type === 'datetime-local')[0].props.onChange({target: {value}});
  return {requests, pending, render, initial, dueAt, inputText, inputDate,
    fill: () => {inputText('Synthetic draft'); inputDate(localDate(dueAt));},
    submit: () => {const tree = render(); return () => tree.props.onSubmit({preventDefault() {}});},
    locale: value => findAll(render(), n => n.type === 'select')[1].props.onChange({target: {value}}),
    setTargets: value => {props.targets = value;},
    selectTarget: value => findAll(render(), n => n.type === 'select')[0].props.onChange({target: {value}}),
    refreshes: () => refreshes, cancellations: () => cancellations,
    failRefresh: value => {refreshError = value;}, releaseRefresh: () => releaseRefresh(),
    resolve: (index, status = 200, value = {}) => pending[index].resolve(Response.json(value, {status})),
    reject: index => pending[index].reject(Error('Synthetic network failure')),
    dispose: () => {globalThis.fetch = previousFetch; releaseRefresh(); pending.forEach(p => p.resolve(Response.json({}, {status: 503})));},
  };
}
