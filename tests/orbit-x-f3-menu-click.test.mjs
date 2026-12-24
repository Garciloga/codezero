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
assert.match(source,/const MOBILE_SHELL_QUERY = MOBILE_OPERATIONAL_QUERY;/);
const navigation=readFileSync(new URL('../lib/mobile-operational-navigation.ts',import.meta.url),'utf8');
const query=navigation.match(/export const MOBILE_OPERATIONAL_QUERY = ("[^"\n]+");/);
assert.ok(query,'Actual mobile viewport query is required');
const MOBILE_SHELL_QUERY=JSON.parse(query[1]);

class MockElement{
 constructor(link=true){this.link=link}
 closest(selector){return selector==='a'&&this.link?this:null}
}

function run(event={},options={}){
 const menu={current:{open:true}};
 let focusCount=0;
 const document={getElementById:id=>id==='main-content'?{focus(){focusCount++}}:null};
 const path='/inicio';
 const menuNavigationFromPath={current:null};
 const context={menu,document,Element:MockElement,path,menuNavigationFromPath,MOBILE_SHELL_QUERY,
  matchMedia:(value)=>{assert.equal(value,MOBILE_SHELL_QUERY);return {matches:options.mobile!==false}}};
 const click=runInNewContext('(function(event){'+body+'})',context,{timeout:1000});
 click({button:0,defaultPrevented:false,target:new MockElement(options.link!==false),...event});
 return {open:menu.current.open,focusCount,fromPath:menuNavigationFromPath.current};
}

const closes=[
 ['ordinary mobile click',{}],
 ['keyboard activation without pointer detail',{detail:0}],
];
for(const [label,event] of closes){
 test('F3 mobile menu: '+label+' closes and defers focus until route commit',()=>{
  assert.deepEqual(run(event),{open:false,focusCount:0,fromPath:'/inicio'});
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
  assert.deepEqual(run(event),{open:true,focusCount:0,fromPath:null});
 });
}

test('F3 mobile menu: clicks without a linked ancestor do not collapse the panel',()=>{
 assert.deepEqual(run({}, {link:false}),{open:true,focusCount:0,fromPath:null});
});
test('F3 mobile menu: clicks on desktop do not collapse the disclosure',()=>{
 assert.deepEqual(run({}, {mobile:false}),{open:true,focusCount:0,fromPath:null});
});
