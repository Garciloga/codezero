import test from 'node:test';
import assert from 'node:assert/strict';
import {prismaPositionQaEnabled} from '../lib/prisma-evolution/position-content/position-qa-flag.ts';
import {decodePositionWrite} from '../lib/prisma-evolution/position-content/position-http.ts';
import {positionSeason} from '../lib/prisma-evolution/position-content/registry.ts';
import {POSITION_TREE_KEYS} from '../lib/prisma-evolution/position-trees.ts';

const qa = {
  CODEZERO_PRISMA_POSITIONS_QA:'1',CODEZERO_PRISMA_SEASONS:'1',CODEZERO_DETROID:'1',
  CODEZERO_WORKSPACE_SANDBOX:'1',CODEZERO_ENVIRONMENT:'sandbox',
  CODEZERO_SANDBOX_PROJECT_REF:'lfbviwinvgcydgcpfezp',
  NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co',
  VERCEL_ENV:'preview',
};

test('QA feature requires its own flag, Detroid, Prisma, verified sandbox and exact QA project',()=>{
  assert.equal(prismaPositionQaEnabled(qa),true);
  for(const key of ['CODEZERO_PRISMA_POSITIONS_QA','CODEZERO_PRISMA_SEASONS','CODEZERO_DETROID','CODEZERO_WORKSPACE_SANDBOX']){
    assert.equal(prismaPositionQaEnabled({...qa,[key]:'0'}),false,key);
  }
  assert.equal(prismaPositionQaEnabled({...qa,CODEZERO_ENVIRONMENT:'production',VERCEL_ENV:'production'}),false);
  assert.equal(prismaPositionQaEnabled({...qa,VERCEL_ENV:'production'}),false);
  assert.equal(prismaPositionQaEnabled({...qa,CODEZERO_SANDBOX_PROJECT_REF:'kwfzhpapvpdatdfwhouf',NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co'}),false);
  assert.equal(prismaPositionQaEnabled({...qa,NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co'}),false);
  assert.equal(prismaPositionQaEnabled({...qa,CODEZERO_SANDBOX_PROJECT_REF:'local',NEXT_PUBLIC_SUPABASE_URL:'http://localhost:54321'}),false);
  assert.equal(prismaPositionQaEnabled({}),false);
});

const base={
  action:'start', id:'pz_1234567890abcdef',position:'customer_success',role:'employee',
  experience:'practiced',comparisonAuthorized:false,
};

test('strict request decoder accepts canonical role-specific starts and valid decisions',()=>{
  for(const position of POSITION_TREE_KEYS){
    const r=decodePositionWrite({...base,position});
    assert.equal(r?.action,'start',position);
    assert.equal(r?.position,position);
  }
  const command={requestId:'run-1',node:'brief',choice:'verify',reason:'Reviso las consecuencias antes de actuar.',confidence:75,assistance:'independent'};
  assert.equal(decodePositionWrite({action:'decide',id:base.id,revision:2,command})?.action,'decide');
});

test('strict request decoder rejects injected metadata, spoofed positions and explorations',()=>{
  const invalid=[
    {...base,position:'super_admin'},
    {...base,position:'customer_support',ownerId:'victim'},
    {...base,role:'super_admin'},
    {...base,experience:'superuser'},
    {...base,comparisonAuthorized:'yes'},
    {...base,plan:'pro'},
    {...base,organizationId:'org-victim'},
    {...base,id:'bad id'},
    {action:'explore',id:base.id,chapterKey:'position-customer_success-s1',asRole:'admin',commands:[]},
    {action:'decide',id:base.id,revision:1,command:{node:'brief',choice:'verify'}},
    null, [], {}, 'start',
  ];
  for(const item of invalid)assert.equal(decodePositionWrite(item),null,JSON.stringify(item));
});

test('every preview source remains editorial draft and cannot be published by the decoder',()=>{
  for(const position of POSITION_TREE_KEYS){
    assert.equal(positionSeason(position).length,36);
    assert.ok(positionSeason(position).every(ch=>ch.status==='draft'));
  }
  assert.equal(decodePositionWrite({...base,status:'published'}),null);
});
