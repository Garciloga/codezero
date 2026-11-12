import assert from 'node:assert/strict';
import {renderToStaticMarkup} from 'react-dom/server';
import {naraCareerChatFixture, tick} from '../tests/helpers/nara-career-chat-fixture.mjs';

const file = process.argv[2];
if (!file) throw Error('Usage: node scripts/compare-nara-career-actions.mjs <baseline-chat.tsx>');
async function scenario(file, duplicate) {
  const x = naraCareerChatFixture({file});
  try {
    const initialHTML = renderToStaticMarkup(x.render());
    x.input('¿Cómo voy?'); const actions = x.controls(); actions.submit();
    if (duplicate) {actions.submit(); actions.suggest();}
    const result = {posts: x.requests.length, userTurns: x.messages().filter(m => m.from === 'you').length};
    const waitingHTML = renderToStaticMarkup(x.render());
    x.pending.forEach((_, index) => x.resolve(index)); await tick(); await tick();
    return {...result, initialHTML, waitingHTML, html: renderToStaticMarkup(x.render()),
      replyTurns: x.messages().filter(m => m.from === 'nara').length - 1};
  } finally {x.dispose();}
}
const before = await scenario(file, true), after = await scenario(undefined, true);
assert.equal(before.posts, 3); assert.equal(after.posts, 1);
assert.equal(before.userTurns, 3); assert.equal(after.userTurns, 1);
assert.equal(before.replyTurns, 3); assert.equal(after.replyTurns, 1);
const singleBefore = await scenario(file, false), singleAfter = await scenario(undefined, false);
for (const state of ['initialHTML','waitingHTML','html']) assert.equal(singleBefore[state], singleAfter[state]);
console.log(JSON.stringify({before: {posts: before.posts, userTurns: before.userTurns, replyTurns: before.replyTurns},
  after: {posts: after.posts, userTurns: after.userTurns, replyTurns: after.replyTurns},
  sameSingleActionHTML: true, checkedStates: ['initial','waiting','completed'], normalization: 'none',
  scope: 'real component/event closures with mocked hooks and HTTP; not browser latency or Web Vitals'}));
