import test from 'node:test';
import assert from 'node:assert/strict';
import {mayUseLaboratory, requireLaboratoryPermission} from '../lib/detroid/enterprise/access.ts';
import {configureSyntheticCompany} from '../lib/detroid/enterprise/synthetic-company.ts';
const org = id => ({id,active:true});
const snapshot = (organizationId,userId,role='learner',grants=[])=>({
 profile:{id:userId,status:'active'},organization:org(organizationId),
 membership:{organizationId,userId,role,active:true},laboratoryGrants:grants,
});
const grant=(organizationId,userId,permission,teamId=null)=>({organizationId,userId,permission,teamId,active:true});
const scope=(organizationId,teamId=null)=>({organizationId,teamId});
const all=['read','edit','review','publish','assign'];

test('owner and admin receive the five distinct lab permissions only in their own organization',()=>{
 for(const role of ['owner','admin'])for(const action of all){
  assert.equal(mayUseLaboratory(snapshot('org-a','a',role),'a',scope('org-a'),action),true);
  assert.equal(mayUseLaboratory(snapshot('org-a','a',role),'a',scope('org-b'),action),false);
 }
});
test('manager, supervisor and learner are denied by default; generic team and branding grants cannot escalate',()=>{
 for(const role of ['manager','supervisor','learner']){
  const s={...snapshot('org-a','a',role),can_brand:true,can_view:true,can_invite:true};
  for(const action of all)assert.equal(mayUseLaboratory(s,'a',scope('org-a'),action),false);
 }
});
test('permissions remain separate and cannot cross assigned team scope',()=>{
 const s=snapshot('org-a','a','manager',[grant('org-a','a','review','team-1'),grant('org-a','a','read','team-1')]);
 for(const action of ['edit','publish','assign'])assert.equal(mayUseLaboratory(s,'a',scope('org-a','team-1'),action),false);
 assert.equal(mayUseLaboratory(s,'a',scope('org-a','team-1'),'review'),true);
 assert.equal(mayUseLaboratory(s,'a',scope('org-a','team-2'),'review'),false);
 assert.equal(mayUseLaboratory(s,'a',scope('org-a'),'review'),false);
 assert.equal(mayUseLaboratory(s,'a',scope('org-b','team-1'),'review'),false);
});
test('mismatching snapshot identities, memberships, organization and grants always deny',()=>{
 const valid=snapshot('org-a','a','learner',[grant('org-a','a','read')]);
 const altered=[{...valid,profile:{...valid.profile,id:'other'}},{...valid,organization:org('org-b')},
  {...valid,membership:{...valid.membership,userId:'other'}},
  {...valid,membership:{...valid.membership,organizationId:'org-b'}},
  {...valid,laboratoryGrants:[grant('org-b','a','read')]},
  {...valid,laboratoryGrants:[grant('org-a','other','read')]}];
 for(const s of altered)assert.equal(mayUseLaboratory(s,'a',scope('org-a'),'read'),false);
});
test('inactive profile, organization, membership and revoked grant fail closed',()=>{
 const s=snapshot('org-a','a','supervisor',[grant('org-a','a','read')]);
 for(const field of ['profile','organization','membership']){
  const mutated=structuredClone(s);
  if(field==='profile')mutated.profile.status='suspended';else mutated[field].active=false;
  assert.equal(mayUseLaboratory(mutated,'a',scope('org-a'),'read'),false);
 }
 s.laboratoryGrants[0].active=false;
 assert.equal(mayUseLaboratory(s,'a',scope('org-a'),'read'),false);
});
test('authorization reloads live state after role change, revocation, and reactivation across tenants',async()=>{
 const data=new Map([['org-a:a',snapshot('org-a','a','owner')],['org-b:b',snapshot('org-b','b','owner')]]);
 let loads=0;
 const source={async loadAccessSnapshot(userId,organizationId){loads++;return structuredClone(data.get(organizationId+':'+userId)??null);}};
 await requireLaboratoryPermission(source,'a',scope('org-a'),'publish');
 data.set('org-a:a',snapshot('org-a','a','manager'));
 await assert.rejects(requireLaboratoryPermission(source,'a',scope('org-a'),'publish'),/NOT_FOUND/);
 data.get('org-a:a').membership.active=false;
 await assert.rejects(requireLaboratoryPermission(source,'a',scope('org-a'),'read'),/NOT_FOUND/);
 await assert.rejects(requireLaboratoryPermission(source,'a',scope('org-b'),'read'),/NOT_FOUND/);
 await requireLaboratoryPermission(source,'b',scope('org-b'),'read');
 assert.equal(loads,5);
});
test('unavailable providers, unknown resources and invalid identities fail closed',async()=>{
 const broken={async loadAccessSnapshot(){throw Error('down');}};
 await assert.rejects(requireLaboratoryPermission(broken,'a',scope('org-a'),'read'),/LAB_ACCESS_UNAVAILABLE/);
 await assert.rejects(requireLaboratoryPermission(broken,'',scope('org-a'),'read'),/INVALID_LAB_ACCESS_REQUEST/);
 await assert.rejects(requireLaboratoryPermission(broken,'a',scope(''),'read'),/INVALID_LAB_ACCESS_REQUEST/);
 assert.equal(mayUseLaboratory(null,'a',scope('org-a'),'read'),false);
});
test('synthetic company creates normalized, bounded fictional case without personal contact data',()=>{
 const input={name:'  Compañía Horizonte  ',sector:' Servicios ',context:'Empresa ficticia afronta decisiones de capacidad.',
 challenges:['Clientes simulados insatisfechos'],resources:['Presupuesto ficticio'],objectives:['Mejorar decisiones']};
 const company=configureSyntheticCompany(input);
 assert.equal(company.name,'Compañía Horizonte');assert.equal(company.sector,'Servicios');
 assert.equal(company.dataClassification,'synthetic');assert.equal(company.challenges.length,1);
 assert.equal(input.sector,' Servicios ');
 for(const bad of [
  {...input,context:'Enviar datos a private@corp.test'},
  {...input,resources:['Llama al +52 5512345678']},
  {...input,objectives:['https://example.org/data']},
  {...input,name:'<script>'},
  {...input,context:'x'.repeat(2001)},
  {...input,sector:'\u202eTexto'},
  {...input,challenges:[]},
 ])assert.throws(()=>configureSyntheticCompany(bad),/INVALID_SYNTHETIC_CONTEXT|INVALID_COMPANY_NAME/);
});
