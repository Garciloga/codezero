import assert from 'node:assert/strict';
import {renderToStaticMarkup} from 'react-dom/server';
import {naraEditorFixture, futureISO, tick} from '../tests/helpers/nara-editor-fixture.mjs';
const file = process.argv[2];
if (!file) throw Error('Usage: node scripts/compare-nara-editor-actions.mjs <baseline-editor.tsx>');
const dueAt = futureISO();
async function scenario(file, editing, duplicate) {
  const x = naraEditorFixture({file, editing, dueAt});
  try {
    x.fill(); const initial = renderToStaticMarkup(x.render()), submit = x.submit(); submit(); if (duplicate) submit();
    const pending = renderToStaticMarkup(x.render()), posts = x.requests.length;
    x.requests.forEach((_, i) => x.resolve(i)); await tick(); await tick();
    return {posts, refreshes: x.refreshes(), cancellations: x.cancellations(), initial, pending,
      completed: renderToStaticMarkup(x.render())};
  } finally {x.dispose();}
}
for (const editing of [false, true]) {
  const before = await scenario(file, editing, true), after = await scenario(undefined, editing, true);
  assert.equal(before.posts, 2); assert.equal(after.posts, 1); assert.equal(after.refreshes, 1);
  const singleBefore = await scenario(file, editing, false), singleAfter = await scenario(undefined, editing, false);
  for (const state of ['initial','pending','completed']) assert.equal(singleBefore[state], singleAfter[state]);
  console.log(JSON.stringify({editing, postsBefore: before.posts, postsAfter: after.posts,
    refreshesBefore: before.refreshes, refreshesAfter: after.refreshes,
    cancellationsBefore: before.cancellations, cancellationsAfter: after.cancellations,
    sameSingleActionHTML: true, normalization: 'none', scope: 'mock hooks/HTTP; not DB writes or production latency'}));
}
