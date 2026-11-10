import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {attemptId} from '../lib/detroid/http.ts';
import {attemptListCursor} from '../lib/detroid/attempt-list.ts';
const require=createRequire(import.meta.url);
function fixture({enabled=true,session=true,allowed=true}={}){
 let calls=0,input;
 const sessionValue={actor:{id:'owner',active:true},service:{attempts:async()=>({attempts:[],nextCursor:null})},revalidate:async()=>allowed};
 const mocks={
  '../../../lib/detroid/learning-server':{prismaAcademyEnabled:()=>false},'next/link':{default:()=>null},'../../components/line-icon':{default:()=>null},'./page.module.css':{default:{}},'../../design-system/app-components.css':{},
  'next/navigation':{notFound(){throw Error('404')},redirect(){throw Error('LOGIN')}},
  '../../../lib/detroid/server':{prismaExperienceEnabled:()=>enabled,personalDetroidSession:async()=>{calls++;return session?sessionValue:null}},
  '../../../lib/detroid/experience-reader':{readPrismaExperience:async(s,i)=>{input=i;return {lease:{kind:'ready',scope:{kind:'individual',attempt:null,comparisonPair:null}},views:{}}}},
  '../../../lib/detroid/http':{attemptId},'../../../lib/detroid/attempt-list':{attemptListCursor},
  '../../../lib/localization/server':{localeContext:async()=>({locale:'es'})},
  '../../components/detroid/experience/experience-surface':{default:()=>null},
 };
 const module={exports:{}};
 const code=ts.transpileModule(readFileSync('app/detroid/experiencia/page.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 new Function('require','module','exports',code)(name=>name in mocks?mocks[name]:require(name),module,module.exports);
 return {page:params=>module.exports.default({searchParams:Promise.resolve(params)}),calls:()=>calls,input:()=>input};
}
test('flag disabled denies before opening a session',async()=>{const f=fixture({enabled:false});await assert.rejects(f.page({}),/404/);assert.equal(f.calls(),0)});
test('unauthenticated experience redirects to login',async()=>{await assert.rejects(fixture({session:false}).page({}),/LOGIN/)});
test('unknown, repeated and malformed parameters fail before data access',async()=>{
 for(const params of [{user:'other'},{attempt:['a','b']},{compare:'../../private'},{before:'invalid'}]){const f=fixture();await assert.rejects(f.page(params),/404/);assert.equal(f.calls(),0)}
});
test('native GET form empty comparison means no paired read',async()=>{const f=fixture();await f.page({attempt:'left',compare:''});assert.equal(f.input().compareId,undefined)});
test('session revoked after listing never renders cached personal data',async()=>{await assert.rejects(fixture({allowed:false}).page({attempt:'left'}),/404/)});
