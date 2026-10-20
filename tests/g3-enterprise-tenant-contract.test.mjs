import test from 'node:test';
import assert from 'node:assert/strict';
import {QA_ORIGIN,QA_HOST,QA_PROJECT,ORGS,ACTORS,authorizedAppRequest,stateBelongsToQa,deniedForeignPage} from '../scripts/g3-enterprise-tenant-browser-qa.mjs';

test('G3 test domain and fixtures are fixed to synthetic QA',()=>{
  assert.equal(QA_HOST,'codezero-po1vvatip-codezerov1.vercel.app');
  assert.equal(QA_PROJECT,'lfbviwinvgcydgcpfezp');
  assert.deepEqual(Object.keys(ORGS),['A','B']);
  assert.equal(ACTORS.length,5);
  assert.deepEqual(ACTORS.map(x=>x.state),['a-owner','a-learner','finance','staff','outsider']);
});

test('G3 browser blocks writes and off-origin traffic',()=>{
  assert.ok(authorizedAppRequest(QA_ORIGIN+'/teams','GET'));
  assert.ok(authorizedAppRequest(QA_ORIGIN+'/teams','HEAD'));
  for(const method of ['POST','PATCH','PUT','DELETE']){
    assert.equal(authorizedAppRequest(QA_ORIGIN+'/api/teams/manage',method),false);
  }
  assert.equal(authorizedAppRequest('https://codezero-nine.vercel.app/teams','GET'),false);
  assert.equal(authorizedAppRequest('https://lfbviwinvgcydgcpfezp.supabase.co/rest/v1/organizations','GET'),false);
  assert.equal(authorizedAppRequest('https://example.org/','GET'),false);
});

test('G3 state acceptance uses only QA-project-bound names',()=>{
  const good={cookies:[{name:'sb-'+QA_PROJECT+'-auth-token',domain:QA_HOST}],origins:[]};
  assert.equal(stateBelongsToQa(good),true);
  assert.equal(stateBelongsToQa({cookies:[],origins:[]}),false);
  assert.equal(stateBelongsToQa({cookies:[{name:'sb-aaaaaaaaaaaaaaaaaaaa-auth-token',domain:QA_HOST}],origins:[]}),false);
  assert.equal(stateBelongsToQa({cookies:[{name:'sb-'+QA_PROJECT+'-auth-token',domain:'another.example'}],origins:[]}),false);
  assert.equal(stateBelongsToQa({cookies:[...good.cookies,{name:'sb-aaaaaaaaaaaaaaaaaaaa-auth-token',domain:QA_HOST}],origins:[]}),false);
});

test('G3 foreign page is denied only on safe status or redirect',()=>{
  const other=ORGS.B.id;
  assert.equal(deniedForeignPage('/dashboard',200,other),true);
  assert.equal(deniedForeignPage('/teams/'+other+'/people',403,other),true);
  assert.equal(deniedForeignPage('/teams/'+other+'/people',200,other),false);
  assert.equal(deniedForeignPage('/dashboard',500,other),false);
});
