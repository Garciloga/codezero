import test from 'node:test';
import assert from 'node:assert/strict';
import {naraCareerChatFixture, findAll, tick, reply} from './helpers/nara-career-chat-fixture.mjs';

test('submit and suggestion share one synchronous gate before commit, with immediate busy feedback', async t => {
  const x = naraCareerChatFixture(); t.after(x.dispose);
  x.input('  ¿Cómo voy?  '); const a = x.controls();
  a.submit(); a.submit(); await a.suggest();
  assert.equal(x.requests.length, 1);
  assert.deepEqual(x.requests[0], {url: '/api/nara/desarrollo', method: 'POST', headers: {'Content-Type': 'application/json'}, body: {message: '¿Cómo voy?', locale: 'es'}});
  assert.deepEqual(x.messages().map(m => m.from), ['nara','you']);
  const busy = x.render();
  assert.ok(findAll(busy, node => node.type === 'button').every(node => node.props.disabled));
  assert.equal(findAll(busy, node => node.type === 'button' && node.props.type === 'submit')[0].props.children, x.copy.sending);
  x.input('Siguiente pregunta'); x.controls().submit(); await x.controls().suggest(1);
  assert.equal(x.requests.length, 1);
  assert.equal(findAll(x.render(), node => node.type === 'textarea')[0].props.value, 'Siguiente pregunta');
  x.resolve(0); await tick(); await tick();
  assert.deepEqual(x.messages().map(m => m.from), ['nara','you','nara']);
  assert.equal(findAll(x.render(), node => node.type === 'button' && node.props.type === 'submit')[0].props.children, x.copy.send);
  assert.ok(findAll(x.render(), node => node.props?.href === '/mi-evolucion').length);
  x.controls().submit(); assert.equal(x.requests.length, 2);
  assert.equal(x.requests[1].body.message, 'Siguiente pregunta');
  x.resolve(1); await tick();
});

test('HTTP and malformed JSON failures show the existing error and allow an explicit retry', async t => {
  const x = naraCareerChatFixture(); t.after(x.dispose);
  for (const [index, failure] of ['429','503','json'].entries()) {
    x.controls().suggest();
    if (failure === 'json') x.malformed(index); else x.resolve(index, {}, Number(failure));
    await tick(); await tick();
    assert.equal(x.messages().at(-1).text, x.copy.error);
    assert.ok(findAll(x.render(), node => node.type === 'button' && node.props.type === 'button').every(node => !node.props.disabled));
  }
  assert.equal(x.requests.length, 3);
  x.controls().suggest(); x.resolve(3); await tick();
  assert.notEqual(x.messages().at(-1).text, x.copy.error);
});

test('network and synchronous transport failures release the gate without automatic retries', async t => {
  const x = naraCareerChatFixture(); t.after(x.dispose);
  x.controls().suggest(); x.reject(0); await tick(); await tick();
  assert.equal(x.requests.length, 1); assert.equal(x.messages().at(-1).text, x.copy.error);
  x.throwNext(); await x.controls().suggest();
  assert.equal(x.requests.length, 2); assert.equal(x.messages().at(-1).text, x.copy.error);
  const a = x.controls(); const accepted = a.suggest(), blocked = a.suggest();
  assert.equal(x.requests.length, 3); await blocked;
  x.resolve(1); await accepted;
});

test('blank input does not claim the gate; trimming and the 500-character request limit remain', async t => {
  const x = naraCareerChatFixture(); t.after(x.dispose);
  x.input('   '); x.controls().submit(); assert.equal(x.requests.length, 0);
  assert.ok(findAll(x.render(), node => node.type === 'button' && node.props.type === 'button').every(node => !node.props.disabled));
  x.input('  ' + 'x'.repeat(501) + '  '); x.controls().submit();
  assert.equal(x.requests.length, 1); assert.equal(x.requests[0].body.message, 'x'.repeat(500));
  x.resolve(0); await tick();
});

test('all four locales preserve reply templates, fallback, links and deliberate repeated questions after completion', async () => {
  for (const locale of ['es','en','pt','fr']) {
    const x = naraCareerChatFixture({locale});
    try {
      const first = x.controls().suggest(); x.resolve(0); await first;
      assert.equal(x.requests[0].body.locale, locale);
      assert.equal(x.messages().at(-1).text, x.copy.answers.progress.replace('{0}', '12').replace('{1}', '3').replace('{2}', '2'));
      const second = x.controls().suggest();
      assert.equal(x.requests[1].body.message, x.requests[0].body.message);
      x.resolve(1, {...reply, key: 'unrecognized-fixture-key'}); await second;
      assert.equal(x.messages().at(-1).text, x.copy.answers.unknown);
      assert.equal(x.messages().filter(m => m.from === 'you').length, 2);
    } finally {x.dispose();}
  }
});
