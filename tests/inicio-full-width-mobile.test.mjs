import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Inicio uses dedicated page scope; other routes keep .wrap',()=>{
  const p=read('app/inicio/page.tsx');
  assert.match(p,/<main className="wrap inicio-page">/);
});
test('Inicio phone page reduces outer margins safely',()=>{
  const css=read('app/inicio/inicio.css');
  assert.match(css,/@media \(max-width: 600px\)/);
  assert.match(css,/\.vivo-content main\.wrap\.inicio-page\s*\{[\s\S]*?padding-inline: 8px/);
  assert.match(css,/@media \(max-width: 360px\)/);
  assert.match(css,/padding-inline: 6px/);
  assert.match(css,/env\(safe-area-inset-bottom/);
});
test('Tabs and hero fill the mobile column without widening the viewport',()=>{
  const css=read('app/inicio/inicio.css');
  assert.match(css,/\.inicio-page \.inicio-tabs\s*\{[\s\S]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css,/\.inicio-page \.inicio-hero\s*\{[\s\S]*?width: 100%/);
  assert.match(css,/\.inicio-page \.inicio-next\s*\{[\s\S]*?width: 100%/);
  assert.match(css,/\.inicio-page \.inicio-heat-scroll\s*\{[\s\S]*?overflow-x: auto/);
});
