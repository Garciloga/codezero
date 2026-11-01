import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

// Test the actual navigation click handler without loading Next.js.
// The test is intentionally isolated: it cannot certify browser/device behavior.
const source=readFileSync(new URL('../app/components/vivo-shell.tsx',import.meta.url),'utf8');
const marker='<nav aria-label="Navegación de Garciloga" onClick={event => {';
const start=source.indexOf(marker);
const end=source.indexOf('            }}>',start);
assert.ok(start>=0&&end>start,'Could not locate actual mobile menu click handler');
const body=source.slice(start+marker.length,end);
// The handler reads the module-level breakpoint; inject the real value so the
// harness evaluates the same mobile query the shell ships with.
const queryMatch=source.match(/const MOBILE_SHELL_QUERY = ("[^"]+");/);
assert.ok(queryMatch,'Could not locate MOBILE_SHELL_QUERY');
const MOBILE_SHELL_QUERY=JSON.parse(queryMatch[1]);

class MockElement{
 constructor(link=true){this.link=link}
 closest(selector){return selector==='a'&&this.link?this:null}
}

function run(event={},options={}){
 const menu={current:{open:true}};
 let focusCount=0;
 const document={getElementById:id=>id==='main-content'?{focus(){focusCount++}}:null};
 const context={menu,document,Element:MockElement,MOBILE_SHELL_QUERY,
  matchMedia:query=>{assert.equal(query,MOBILE_SHELL_QUERY);return {matches:options.mobile!==false};}};
 const click=runInNewContext('(function(event){'+body+'})',context,{timeout:1000});
 click({button:0,defaultPrevented:false,target:new MockElement(options.link!==false),...event});
 return {open:menu.current.open,focusCount};
}

const closes=[
 ['ordinary mobile click',{}],
 ['keyboard activation without pointer detail',{detail:0}],
];
for(const [label,event] of closes){
 test('F3 mobile menu: '+label+' closes and moves focus once',()=>{
  assert.deepEqual(run(event),{open:false,focusCount:1});
 });
}

const ignored=[
 ['Ctrl/Cmd new tab (Ctrl)',{ctrlKey:true}],
 ['Ctrl/Cmd new tab (Meta)',{metaKey:true}],
 ['Shift-click',{shiftKey:true}],
 ['Alt-click',{altKey:true}],
 ['non-primary button',{button:1}],
 ['already prevented click',{defaultPrevented:true}],
];
for(const [label,event] of ignored){
 test('F3 mobile menu: '+label+' preserves menu and focus',()=>{
  assert.deepEqual(run(event),{open:true,focusCount:0});
 });
}

test('F3 mobile menu: clicks without a linked ancestor do not collapse the panel',()=>{
 assert.deepEqual(run({}, {link:false}),{open:true,focusCount:0});
});
test('F3 mobile menu: clicks on desktop do not collapse the disclosure',()=>{
 assert.deepEqual(run({}, {mobile:false}),{open:true,focusCount:0});
});
