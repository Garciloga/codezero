import test from 'node:test';
import assert from 'node:assert/strict';
import {mayUseLaboratory, requireLaboratoryPermission} from '../lib/detroid/enterprise/access.ts';

const scope=(teamId)=> teamId===undefined?{organizationId:'org-a'}:{organizationId:'org-a',teamId};
const snapshot=(grants=[],role='manager')=>({
  profile:{id:'member',status:'active'},
  organization:{id:'org-a',active:true},
  membership:{userId:'member',organizationId:'org-a',active:true,role},
  laboratoryGrants:grants,
});
const grant=(teamId)=>({active:true,organizationId:'org-a',userId:'member',permission:'read',teamId});
const permit=(grants,resource=scope())=>mayUseLaboratory(snapshot(grants),'member',resource,'read');

test('missing teamId cannot grant organization-wide reads',()=>assert.equal(permit([{active:true,organizationId:'org-a',userId:'member',permission:'read'}]),false));
test('undefined teamId cannot grant team-specific reads',()=>assert.equal(permit([grant(undefined)],scope('team-1')),false));
test('invalid null grant is denied rather than throwing',()=>assert.equal(permit([null]),false));
test('undefined and primitive grants are ignored rather than throwing',()=>assert.equal(permit([undefined,false,0,'hello']),false));
test('malformed grant before a valid grant does not block legitimate scoped access',()=>assert.equal(permit([null,grant('team-1')],scope('team-1')),true));
test('explicit null represents an organization-wide grant',()=>{
 assert.equal(permit([grant(null)],scope()),true);
 assert.equal(permit([grant(null)],scope('team-1')),true);
});
test('team-scoped grant cannot authorize whole organization or a different team',()=>{
 assert.equal(permit([grant('team-1')],scope('team-1')),true);
 assert.equal(permit([grant('team-1')],scope()),false);
 assert.equal(permit([grant('team-1')],scope('team-2')),false);
});
test('malformed empty or control-character team scopes deny',()=>{
 assert.equal(permit([grant('')],scope('')),false);
 assert.equal(permit([grant('\u0000')],scope()),false);
});
test('cross-organization forgery does not authorize',()=>assert.equal(permit([{...grant(null),organizationId:'org-b'}]),false));
test('owner and admin still retain explicit built-in role permissions',()=>{
 for(const role of ['owner','admin'])assert.equal(mayUseLaboratory(snapshot([null],role),'member',scope(),'publish'),true);
});
test('default manager without grants never gains permission',()=>assert.equal(permit([]),false));
test('requireLaboratoryPermission responds uniformly NOT_FOUND to corrupt grant record',async()=>{
 const source={async loadAccessSnapshot(){return snapshot([null,{...grant(undefined)}]);}};
 await assert.rejects(requireLaboratoryPermission(source,'member',scope(),'read'),/NOT_FOUND/);
});
