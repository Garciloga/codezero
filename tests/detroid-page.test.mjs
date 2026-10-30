import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import {loadTs} from './helpers/load-typescript.mjs';
import {journey} from '../lib/detroid/retrospective.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {detroidCopy} from '../lib/localization/detroid.ts';
const {presentJourney}=loadTs('lib/detroid/presentation-server.ts');
const require=createRequire(import.meta.url);
function fixture(){
 let enabled=true,signed=true,error=null,reads=0;const exports={};
 const path={id:'attempt-1',revision:0,company:'Horizonte',...journey(FIRST_CHAPTER,[])};
 const mocks={
  'next/navigation':{notFound(){throw Error('PAGE_NOT_FOUND');},redirect(url){throw Error('REDIRECT:'+url);}},
  '../../lib/detroid/server':{detroidEnabled:()=>enabled,prismaExperienceEnabled:()=>false,personalDetroidSession:async()=>signed?{actor:{id:'owner'},plan:'pro',role:'learner',revalidate:async()=>true,campaign:async()=>({chapters:[]}),service:{journey:async()=>{reads++;if(error)throw Error(error);return path;},attempts:async()=>({attempts:[]})}}:null},
  '../../lib/localization/server':{localeContext:async()=>({locale:'en'})},
  '../../lib/detroid/learning-server':{prismaAcademyEnabled:()=>false},
  '../../lib/detroid/presentation-server':{presentJourney},
  '../../lib/detroid/http':loadTs('lib/detroid/http.ts'),
  '../../lib/localization/detroid':{detroidCopy},
  '../components/detroid-player':{default:()=>null},
  '../components/detroid/orbit-prisma-panel':{default:()=>null},
  '../components/p0/prisma-starter-dashboard':{default:()=>null},
  '../../lib/detroid/chapter-runtime':loadTs('lib/detroid/chapter-runtime.ts'),
  '../../lib/detroid/starter-dashboard':loadTs('lib/detroid/starter-dashboard.ts'),
 };
 const code=ts.transpileModule(readFileSync('app/detroid/page.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','exports',code)(name=>mocks[name]??require(name),exports);
 return {page:params=>exports.default({searchParams:Promise.resolve(params)}),disable:()=>enabled=false,logout:()=>signed=false,fail:code=>error=code,reads:()=>reads};
}
test('page checks activation, identity, query and attempt authorization before exposing data',async()=>{
 let f=fixture();f.disable();await assert.rejects(f.page({}),/PAGE_NOT_FOUND/);assert.equal(f.reads(),0);
 f=fixture();f.logout();await assert.rejects(f.page({}),/REDIRECT:\/login/);
 for(const params of [{attempt:['one','two']},{organization_id:'other'},{attempt:'bad/id'}])await assert.rejects(fixture().page(params),/PAGE_NOT_FOUND/);
 f=fixture();f.fail('NOT_FOUND');await assert.rejects(f.page({attempt:'attempt-1'}),/PAGE_NOT_FOUND/);
});
// The page appends the Orbit panel after the player, so locate the player by its props, not by position.
const playerOf=page=>page.props.children.find(child=>child&&child.props&&Object.hasOwn(child.props,'initial'));
test('page delivers only authorized localized state and separates account/attempt component identity',async()=>{
 const f=fixture(),page=await f.page({attempt:'attempt-1'}),player=playerOf(page);
 assert.equal(player.key,'owner:attempt-1');assert.equal(player.props.initial.nodes.length,1);
 assert.equal(player.props.initial.nodes[0].title,'The customer wants a resolution date before renewing. The scope is still unknown.');
 assert.equal(player.props.copy.start,'Start my story');
 assert.equal(page.props.children.length,3,'Orbit X provides three slots while preserving player identity');assert.equal(player.props.locale,'en');
 const start=await fixture().page({});assert.equal(playerOf(start).props.initial,null);
});
test('four locales translate every reached scene without changing evidence or revealing future text',()=>{
 function walk(commands){
  const original=journey(FIRST_CHAPTER,commands),before=JSON.stringify(original);
  for(const locale of ['es','en','pt','fr']){
   const localized=presentJourney(original,locale);
   assert.deepEqual(localized.nodes.map(node=>node.id),original.nodes.map(node=>node.id));
   assert.deepEqual(localized.edges,original.edges);assert.deepEqual(localized.choices.map(choice=>choice.id),original.choices.map(choice=>choice.id));
   assert.equal(localized.nodes[0].decision?.reason,original.nodes[0].decision?.reason);
   if(!commands.length)assert.equal(localized.nodes.length,1);
  }
  assert.equal(JSON.stringify(original),before);
  for(const option of original.choices)walk([...commands,{requestId:original.current,node:original.current,choice:option.id,reason:'Preservar el razonamiento original.',confidence:50,assistance:'independent'}]);
 }
 walk([]);
 for(const locale of ['es','en','pt','fr']){
  const copy=detroidCopy(locale);assert.deepEqual(Object.keys(copy).sort(),Object.keys(detroidCopy('es')).sort());
  assert.ok(Object.values(copy).every(value=>typeof value!=='string'||value.length>0));
 }
});
