import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DIRECTORY_CONSENT_VERSION,parseDirectoryInput,profileActive,anonymousCard,validProgram} from '../lib/talent/directory/model.ts';
import published from '../lib/position-curricula/published.json' with {type:'json'};
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const key=published[0].key;
test('el directorio solo admite especialidades oficiales y consentimiento expreso',()=>{
 assert.equal(validProgram(key),true);
 assert.equal(validProgram('vacante-no-oficial'),false);
 assert.ok(DIRECTORY_CONSENT_VERSION.length>10);
 const info=parseDirectoryInput({program_key:key,professional_name:'Ana Ejemplo',experience_level:'mid',skills:['Negociación','SQL'],agree:true});
 assert.equal(info.professional_name,'Ana Ejemplo');
 assert.equal(info.skills.length,2);
 assert.throws(()=>parseDirectoryInput({...info,agree:false}),/TALENT_INVALID_INPUT/);
 assert.throws(()=>parseDirectoryInput({...info,program_key:'sin_catalogo'}),/TALENT_INVALID_INPUT/);
 assert.throws(()=>parseDirectoryInput({...info,age:23}),/TALENT_INVALID_INPUT/);
});
test('caducidad y revocación impiden exposición',()=>{
 const now=new Date('2026-11-03T12:00:00Z');
 const p={discoverable:true,revoked_at:null,consent_at:'2026-11-01T12:00:00Z',consent_expires_at:'2027-01-01T12:00:00Z'};
 assert.equal(profileActive(p,now),true);
 assert.equal(profileActive({...p,revoked_at:'2026-11-02T12:00:00Z'},now),false);
 assert.equal(profileActive({...p,consent_expires_at:'2026-11-02T12:00:00Z'},now),false);
 assert.equal(profileActive({...p,discoverable:false},now),false);
});
test('las coincidencias no exponen nombre, email, identidad ni notas',()=>{
 const hit=anonymousCard({id:'opaque-id',program_key:key,professional_name:'Ana Ejemplo',
  skills:['negociación'],experience_level:'mid',email:'demo@example.test',phone:'1234567890'});
 assert.deepEqual(Object.keys(hit).sort(),['experience_level','id','program_key','skills','verification'].sort());
 assert.equal(hit.verification,'self_reported');
 assert.doesNotMatch(JSON.stringify(hit),/Ana Ejemplo|example.test|1234567890/);
});
test('el backend no permite busqueda pública ni postulación abierta',async()=>{
 const [employer,join,review,sql,oldRoute]=await Promise.all([
  read('app/api/talent/empresa/[organizationId]/directory/route.ts'),
  read('lib/talent/directory/server.ts'),
  read('app/api/admin/talent/directorio/route.ts'),
  read('supabase/manual/20261103_talent_opt_in_directory.sql'),
  read('app/api/talent/candidate/[organizationId]/route.ts')
 ]);
 assert.match(employer,/requireTalent\(org,permission,'talent.pipeline'\)/);
 assert.match(employer,/profileActive/);
 assert.match(employer,/hasConsent/);
 assert.match(employer,/talent02_permissions/);
 assert.match(employer,/phase!=='published'/);
 assert.match(employer,/anonymousCard/);
 assert.match(join,/email_confirmed_at/);
 assert.match(join,/talent_network_suppression/);
 assert.match(join,/withdrawConsent/);
 assert.match(join,/TALENT_NETWORK_INVITATION_SECRET/);
 assert.match(review,/inviteNetwork/);
 assert.match(sql,/enable row level security/g);
 assert.match(sql,/revoke all on public.talent_directory_profiles/);
 assert.match(oldRoute,/TALENT_JOB_BOARD_REMOVED/);
});
