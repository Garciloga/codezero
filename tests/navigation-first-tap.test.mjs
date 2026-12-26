import test from 'node:test';
import assert from 'node:assert/strict';
import {shouldStartNavigationFeedback as eligible} from '../lib/navigation-feedback.mjs';

const currentHref = 'https://www.garciloga.com/inicio?vista=alumno';
const allowed = href => eligible({href, currentHref});

test('a single normal tap on same-origin navigation starts feedback', () => {
  assert.equal(allowed('/teams/example/people'), true);
  assert.equal(allowed('/inicio?vista=empresa'), true);
  assert.equal(allowed('https://www.garciloga.com/profile'), true);
});

test('hash, same page, external and non-navigation actions do not fake loading', () => {
  for (const href of ['/inicio?vista=alumno', '/inicio?vista=alumno#resumen',
    'https://example.com/', 'mailto:test@example.com', 'javascript:alert(1)', '#resumen', ''])
    assert.equal(allowed(href), false, href);
  for (const options of [{ctrlKey:true},{metaKey:true},{shiftKey:true},{altKey:true},
    {button:1},{target:'_blank'},{download:true},{disabled:true},{external:true}])
    assert.equal(eligible({href:'/profile',currentHref,...options}), false);
  assert.equal(eligible({href:'http://[invalid', currentHref}), false);
});
