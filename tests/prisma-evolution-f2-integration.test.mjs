import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {decodeSeasonWrite,seasonFailureStatus} from '../lib/prisma-evolution/narrative/http.ts';
import {supabaseSeasonRepository} from '../lib/prisma-evolution/narrative/supabase-season-repository.ts';
import {createSeasonService} from '../lib/prisma-evolution/narrative/season-service.ts';
import {PRISMA_ARC} from '../lib/prisma-evolution/narrative/arc.ts';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const UUID='0b6a3c5e-1f2d-4e5a-9b8c-7d6e5f4a3b2c';
const command={requestId:'r1',node:'brief',choice:'listen-marina',reason:'Necesito entender a la clienta.',confidence:60,assistance:'independent'};

test('decoder accepts exact shapes and rejects extras, bad roles and client-supplied state',()=>{
  assert.ok(decodeSeasonWrite({action:'start',id:'a1',role:'admin',experience:'new',comparisonAuthorized:false}));
  assert.equal(decodeSeasonWrite({action:'start',id:'a1',role:'owner',experience:'new',comparisonAuthorized:false}),null);
  assert.equal(decodeSeasonWrite({action:'start',id:'a1',role:'admin',experience:'new',comparisonAuthorized:false,world:{flags:['x']}}),null);
  assert.ok(decodeSeasonWrite({action:'decide',id:'a1',revision:1,command}));
  assert.equal(decodeSeasonWrite({action:'decide',id:'a1',revision:1,command:{...command,reason:'corto'}}),null);
  assert.equal(decodeSeasonWrite({action:'decide',id:'a1',revision:0,command}),null);
  assert.equal(decodeSeasonWrite({action:'decide',id:'../x',revision:1,command}),null);
});

test('failure mapping never leaks internal errors',()=>{
  assert.deepEqual(seasonFailureStatus('REVISION_CONFLICT'),{status:409,error:'REVISION_CONFLICT'});
  assert.deepEqual(seasonFailureStatus('ATTEMPT_NOT_FOUND'),{status:404,error:'ATTEMPT_NOT_FOUND'});
  assert.deepEqual(seasonFailureStatus('connection refused at 10.0.0.1'),{status:500,error:'SEASON_UNAVAILABLE'});
});

function fakeRpc(){
  const rows=new Map();const calls=[];
  return {calls,client:{async rpc(name,args){
    calls.push({name,args});
    assert.equal(name,'prisma_season_attempt_store');
    const row=rows.get(args.p_id);
    if(args.p_action==='read')return {data:{attempt:row&&row.ownerId===args.p_actor?structuredClone(row):null},error:null};
    const ok=args.p_expected===null?!row:(row&&row.revision===args.p_expected&&args.p_attempt.revision===args.p_expected+1);
    if(ok)rows.set(args.p_id,structuredClone(args.p_attempt));
    return {data:{applied:!!ok},error:null};
  }}};
}

test('supabase adapter: actor bound from session, optimistic revision, full play-through',async()=>{
  assert.throws(()=>supabaseSeasonRepository(fakeRpc().client,'not-a-uuid'),/INVALID_ACTOR/);
  const {client,calls}=fakeRpc();
  const svc=createSeasonService(PRISMA_ARC,supabaseSeasonRepository(client,UUID));
  let v=await svc.start({attemptId:'a1',actorId:UUID,role:'admin',experience:'senior'});
  await assert.rejects(svc.start({attemptId:'a1',actorId:UUID,role:'admin',experience:'senior'}),/REVISION_CONFLICT/);
  let n=0;
  while(!v.finishedArc){v=await svc.decide('a1',UUID,v.revision,{...command,requestId:'r'+n,node:v.node.node,choice:v.node.choices[n%v.node.choices.length].id});n++;}
  assert.equal(v.chapter.order,PRISMA_ARC.length);
  assert.ok(calls.every(c=>c.args.p_actor===UUID));
  const other=createSeasonService(PRISMA_ARC,supabaseSeasonRepository(client,'1b6a3c5e-1f2d-4e5a-9b8c-7d6e5f4a3b2c'));
  await assert.rejects(other.view('a1','1b6a3c5e-1f2d-4e5a-9b8c-7d6e5f4a3b2c'),/ATTEMPT_NOT_FOUND/);
});

test('route and page are gated off by default and reuse the existing personal session',()=>{
  const server=read('lib/prisma-evolution/narrative/server.ts');
  assert.match(server,/return prismaSeasonsFlag\(env\) && detroidEnabled\(env\);/);
  assert.match(read('lib/prisma-evolution/narrative/flags.ts'),/env\.CODEZERO_PRISMA_SEASONS === '1'/);
  assert.match(server,/personalDetroidSession\(\)/);
  assert.match(server,/^import 'server-only';/);
  const route=read('app/api/prisma-evolution/season/route.ts');
  assert.equal((route.match(/if\(!prismaSeasonsEnabled\(\)\)return privateJson\(\{error:'NOT_FOUND'\},404\);/g)||[]).length,2);
  assert.match(route,/consumeRateLimit\('prisma-season-write:'/);
  assert.doesNotMatch(route,/stripe|billing|plan_name/i);
  const page=read('app/detroid/temporadas/page.tsx');
  assert.match(page,/if\(!prismaSeasonsEnabled\(\)\)notFound\(\);/);
  assert.match(page,/robots:\{index:false,follow:false\}/);
});

// F4 promoted the reviewed draft to exactly one idempotent, versioned migration with a rollback.
test('season migration: single versioned reconcile of the draft, service_role only',()=>{
  const versioned=readdirSync(new URL('../supabase/migrations',import.meta.url)).filter(f=>f.includes('prisma_season'));
  assert.deepEqual(versioned,['20261031080000_prisma_season_attempts.sql','20261031100000_prisma_season_attempts_owner_list.sql','20261101000000_prisma_season_team_shares.sql']);
  // Team sharing (opt-in) is also private: no grants to anon/authenticated on its tables.
  const shares=read('supabase/migrations/'+versioned[2]);
  for(const t of ['prisma_season_team_shares','prisma_season_team_access_audit'])
    assert.match(shares,new RegExp('revoke all on codezero_private\\.'+t+' from public,anon,authenticated;'));
  assert.doesNotMatch(shares,/grant [^;]* to (anon|authenticated)/);
  assert.match(read('docs/prisma-evolution/migrations-draft/prisma_season_attempts.sql'),/DO NOT auto-deploy/);
  assert.ok(read('supabase/rollbacks/20261031080000_prisma_season_attempts.down.sql').includes('drop table if exists codezero_private.prisma_season_attempts'));
  const sql=read('supabase/migrations/'+versioned[0]);
  assert.match(sql,/create table if not exists codezero_private\.prisma_season_attempts/);
  assert.match(sql,/revoke all on codezero_private\.prisma_season_attempts from public,anon,authenticated;/);
  assert.match(sql,/grant execute on function public\.prisma_season_attempt_store\(uuid,text,text,bigint,jsonb\) to service_role;/);
  assert.match(sql,/revision=p_expected and \(p_attempt->>'revision'\)::bigint=p_expected\+1/);
});

test('player UI: client component, guarded storage, accessible touch targets, no permission claims',()=>{
  const ui=read('app/components/prisma-evolution/season-player.tsx');
  assert.match(ui,/^'use client';/);
  assert.equal((ui.match(/localStorage/g)||[]).length,3);
  assert.match(ui,/try\{return localStorage\.getItem/);
  assert.match(ui,/no cambia tus permisos ni tu puesto real/);
  assert.match(ui,/aria-pressed/);
  const css=read('app/components/prisma-evolution/season-player.module.css');
  assert.match(css,/min-height:48px/);
  assert.match(css,/@media\(max-width:640px\)/);
});

test('explore decoding: role whitelist, bounded commands',()=>{
  assert.ok(decodeSeasonWrite({action:'explore',id:'a1',chapterKey:'pe-s01-c1',asRole:'admin',commands:[command]}));
  assert.equal(decodeSeasonWrite({action:'explore',id:'a1',chapterKey:'pe-s01-c1',asRole:'owner',commands:[]}),null);
  assert.equal(decodeSeasonWrite({action:'explore',id:'a1',chapterKey:'pe-s01-c1',asRole:'admin',commands:Array(51).fill(command)}),null);
  assert.deepEqual(seasonFailureStatus('EXPLORATION_FORBIDDEN'),{status:403,error:'EXPLORATION_FORBIDDEN'});
});

test('navigation: Prisma hub links to seasons only behind the flag; season page links back',()=>{
  const panel=read('app/components/detroid/orbit-prisma-panel.tsx');
  assert.match(panel,/\{prismaSeasonsFlag\(\)&&<Link prefetch=\{false\} className=\{styles\.button\} href="\/detroid\/temporadas">/);
  assert.match(read('app/detroid/temporadas/page.tsx'),/href="\/detroid"/);
  assert.doesNotMatch(read('lib/prisma-evolution/narrative/flags.ts'),/^import /m);
});

test('exploration screen: read-only API call, own role excluded, labels not ids',()=>{
  const ui=read('app/components/prisma-evolution/exploration-panel.tsx');
  assert.match(ui,/^'use client';/);
  assert.match(ui,/action:'explore'/);
  assert.doesNotMatch(ui,/action:'decide'|localStorage/);
  assert.match(ui,/filter\(r=>r!==role\)/);
  assert.match(ui,/x\.label/);
  assert.match(ui,/No se guarda ni cambia tu intento/);
  assert.match(read('app/components/prisma-evolution/season-player.tsx'),/<ExplorationPanel /);
});
