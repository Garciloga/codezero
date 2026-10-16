import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// The browser can submit a form before hydration or after a JavaScript failure.
// Inspect JSX attributes rather than depending on the submit handler executing.
for (const [path, action] of [
  ['app/(public)/login/page.tsx', '/login'],
  ['app/(public)/recover-access/page.tsx', '/recover-access'],
  ['app/reset-password/page.tsx', '/reset-password'],
]) {
  test(`${action} keeps native form submissions out of the URL`, () => {
    const source = ts.createSourceFile(path,
      readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'),
      ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const forms = [];
    function visit(node) {
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const attributes = new Map(node.attributes.properties
          .filter(ts.isJsxAttribute)
          .map(attribute => [attribute.name.getText(source), attribute.initializer]));
        if (node.tagName.getText(source) === 'form') forms.push(attributes);
        // A submit control must not override these security properties.
        assert.equal(attributes.has('formMethod'), false, 'no native method override');
        assert.equal(attributes.has('formAction'), false, 'no native destination override');
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
    assert.ok(forms.length > 0, 'auth page must contain a form');
    for (const attributes of forms) {
      const method = attributes.get('method');
      assert.ok(method && ts.isStringLiteral(method), 'native method must be explicit');
      assert.equal(method.text.toUpperCase(), 'POST', 'credentials must never use GET');
      const destination = attributes.get('action');
      assert.ok(destination && ts.isStringLiteral(destination), 'native action must be explicit');
      assert.equal(destination.text, action, 'use the local page without query tokens');
    }
  });
}
