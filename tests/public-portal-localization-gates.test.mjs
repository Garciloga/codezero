import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import ts from 'typescript';

const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root),'utf8');
const exceptions=JSON.parse(read('scripts/localization-audit-exceptions.json'));
// PR #141 owns the public explorer. Keep this PR independently testable;
// the combined QA branch must execute both gates once the explorer is present.
const portalIntegrated=existsSync(new URL('app/components/public-program-explorer.tsx',root));

function objectProperties(filename,variable) {
  const file=ts.createSourceFile(filename,read(filename),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  let init;
  function walk(node) {
    if(ts.isVariableDeclaration(node)&&node.name.getText(file)===variable)init=node.initializer;
    ts.forEachChild(node,walk);
  }
  walk(file);
  assert.ok(init&&ts.isObjectLiteralExpression(init),filename+' missing '+variable);
  const valueOf=prop=>{
    assert.ok(ts.isPropertyAssignment(prop),filename+' has nonliteral property');
    assert.ok(ts.isStringLiteral(prop.initializer),filename+' has nonliteral value');
    return prop.initializer.text;
  };
  return {file,init,valueOf};
}

test('localization exceptions for public program search only contain invisible search tokens',{skip:!portalIntegrated},()=>{
  const {init,valueOf}=objectProperties('app/(public)/programas/page.tsx','searchTermsByPosition');
  const terms=init.properties.map(valueOf);
  const ignored=exceptions['app/(public)/programas/page.tsx']||[];
  assert.equal(terms.length,9);
  assert.deepEqual(new Set(ignored),new Set(terms));
});

test('inline public explorer exceptions come only from fully authored four-locale copy',{skip:!portalIntegrated},()=>{
  const {file,init}=objectProperties('app/components/public-program-explorer.tsx','translations');
  const actual=new Map();
  for(const language of init.properties){
    assert.ok(ts.isPropertyAssignment(language),language.getText(file));
    assert.ok(ts.isObjectLiteralExpression(language.initializer));
    const names=[];
    const contents=[];
    for(const entry of language.initializer.properties) {
      assert.ok(ts.isPropertyAssignment(entry));
      assert.ok(ts.isStringLiteral(entry.initializer));
      names.push(entry.name.getText(file));
      contents.push(entry.initializer.text);
      assert.ok(entry.initializer.text.trim());
    }
    actual.set(language.name.getText(file),{names,contents});
  }
  assert.deepEqual([...actual.keys()],['es','en','pt','fr']);
  assert.equal(actual.get('es').names.length,14);
  for(const lang of ['en','pt','fr'])assert.deepEqual(actual.get(lang).names,actual.get('es').names);
  const all=new Set([...actual.values()].flatMap(x=>x.contents));
  const ignored=exceptions['app/components/public-program-explorer.tsx']||[];
  assert.equal(new Set(ignored).size,ignored.length);
  for(const phrase of ignored)assert.ok(all.has(phrase),'Exception missing from localized copy: '+phrase);
});

test('visible roadmap and level labels remain audited and translated in all locales',()=>{
  for(const [page,text] of [
    ['app/(public)/pricing/page.tsx','Ver hoja de ruta'],
    ['app/(public)/programas/[position]/page.tsx','Ir directamente a un nivel']
  ]){
    assert.ok(!(exceptions[page]||[]).includes(text),'visible text must not be excepted');
    for(const locale of ['en','pt','fr']){
      const dict=JSON.parse(read('lib/localization/'+locale+'-server.json'));
      assert.ok(typeof dict[text]==='string'&&dict[text].trim()&&dict[text]!==text,locale+': '+text);
    }
  }
});
