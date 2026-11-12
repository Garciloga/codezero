import {createElement} from 'react';
import {loadTs} from './load-typescript.mjs';

export const tick = () => new Promise(resolve => setImmediate(resolve));
export function findAll(tree, predicate) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(child => findAll(child, predicate));
  return [...(predicate(tree) ? [tree] : []), ...findAll(tree.props?.children, predicate)];
}
export const reply = {contractVersion: 1, mode: 'career', intent: 'progress', key: 'progress',
  values: [12, 3, 2], competency: null, links: [{href: '/mi-evolucion', label: 'evolution'}]};

/** Real component/event closures, mocked hook commits and HTTP. No browser. */
export function naraCareerChatFixture({file = 'app/nara/desarrollo/chat.tsx', locale = 'es'} = {}) {
  const slots = [], requests = [], pending = [];
  let cursor = 0, synchronousError = false;
  const hooks = {
    useState(initial) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
      return [slots[index], value => {slots[index] = typeof value === 'function' ? value(slots[index]) : value;}];
    },
    useRef(initial) {const index = cursor++; return slots[index] ??= {current: initial};},
  };
  const copy = loadTs('lib/localization/nara-career.ts').naraCareerCopy(locale);
  const styles = Object.fromEntries(['chat','exchange','me','them','effect','cards','option','replyForm'].map(key => [key,key]));
  const Component = loadTs(file, {react: hooks,
    'next/link': ({href, children, style}) => createElement('a', {href, style}, children),
    '../../detroid/conversaciones/page.module.css': styles,
  }).default;
  const previousFetch = globalThis.fetch;
  globalThis.fetch = (url, options) => {
    requests.push({url, method: options.method, headers: options.headers, body: JSON.parse(options.body)});
    if (synchronousError) {synchronousError = false; throw Error('synthetic synchronous transport failure');}
    return new Promise((resolve, reject) => pending.push({resolve, reject}));
  };
  const render = () => {cursor = 0; return Component({copy, locale});};
  const controls = () => {
    const tree = render();
    return {
      submit: () => findAll(tree, node => node.type === 'form')[0].props.onSubmit({preventDefault() {}}),
      suggest: (index = 0) => findAll(tree, node => node.type === 'button' && node.props.type === 'button')[index].props.onClick(),
    };
  };
  return {copy, requests, pending, render, controls,
    input: value => findAll(render(), node => node.type === 'textarea')[0].props.onChange({target: {value}}),
    messages: () => findAll(render(), node => node.type === 'p' && ['me','them'].includes(node.props.className))
      .map(node => ({from: node.props.className === 'me' ? 'you' : 'nara', text: node.props.children[1]})),
    resolve: (index, value = reply, status = 200) => pending[index].resolve(Response.json(value, {status})),
    malformed: index => pending[index].resolve(new Response('not JSON', {status: 200})),
    reject: index => pending[index].reject(Error('synthetic network failure')),
    throwNext: () => {synchronousError = true;},
    dispose: () => {globalThis.fetch = previousFetch; pending.forEach(item => item.resolve(Response.json({}, {status: 503})));},
  };
}
