import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {renderToStaticMarkup} from 'react-dom/server';
const script=readFileSync('public/theme-init.js','utf8');
function boot(user,entries={},blocked=false){
 const dataset={welcomeUser:user,appearance:'light'},listeners={};
 vm.runInNewContext(script,{document:{documentElement:{dataset},querySelectorAll:()=>[]},window:{addEventListener:(name,fn)=>{listeners[name]=fn;}},localStorage:{getItem:key=>{if(blocked)throw Error('blocked');return entries[key]??null;}},Date});
 return {dataset,listeners,entries};
}
test('first paint respects only the current account hidden/completed preferences, including malformed or blocked storage',()=>{
 const prefix='garciloga:welcome:card-hidden:v1:',progress='garciloga:welcome:v3:';
 assert.equal(boot('A',{[prefix+'A']:'1'}).dataset.welcomeCardVisible,'false');
 assert.equal(boot('B',{[prefix+'A']:'1'}).dataset.welcomeCardVisible,'true');
 assert.equal(boot('A',{[progress+'A']:JSON.stringify({completed:true})}).dataset.welcomeCardVisible,'false');
 assert.equal(boot('A',{[prefix+'A']:'1',[progress+'A']:'malformed'}).dataset.welcomeCardVisible,'false');
 assert.equal(boot('A',{},true).dataset.welcomeCardVisible,'true');
 const state=boot('A');state.entries[prefix+'A']='1';state.listeners['garciloga:welcome:updated']();assert.equal(state.dataset.welcomeCardVisible,'false');
 delete state.entries[prefix+'A'];state.listeners.storage();assert.equal(state.dataset.welcomeCardVisible,'true');
 assert.equal(boot(undefined).dataset.welcomeCardVisible,undefined,'anonymous pages do not read an account preference');
});
test('the actual welcome card renders on the server without opening a modal before mount',async()=>{
 const bundle=await build({entryPoints:['app/components/orbit-welcome-wizard.tsx'],bundle:true,write:false,platform:'node',format:'cjs',packages:'external',jsx:'automatic',loader:{'.css':'empty'},plugins:[{name:'navigation',setup(b){b.onLoad({filter:/\.module\.css$/},()=>({contents:'export default {}',loader:'js'}));b.onResolve({filter:/^next\/(link|navigation)$/},args=>({path:args.path,namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},args=>({loader:'js',resolveDir:process.cwd(),contents:args.path==='next/link'?"import React from 'react';export default function Link({prefetch,children,...props}){return React.createElement('a',props,children)}":"export const useRouter=()=>({replace(){}});export const useSearchParams=()=>new URLSearchParams()"}));}}]});
 const require=createRequire(import.meta.url),module={exports:{}};
 new Function('require','module','exports',bundle.outputFiles[0].text)(require,module,module.exports);
 const React=require('react');const html=renderToStaticMarkup(React.createElement(module.exports.default,{userId:'A',signals:{view:'personal'}}));
 assert.ok(html.includes('data-welcome-card="pending"'));assert.ok(html.includes('data-welcome-card-hide'));assert.ok(!html.includes('<dialog'));
});
