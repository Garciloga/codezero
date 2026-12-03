import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TalentNetwork,verifyImport,validateSource,grantConsent,hasConsent,searchTalent,passiveRadar,rediscover,verifyAudit,planOutreach,dueReminders,acceptReferral,inviteToApply,acceptInvitation,expiringConsents,contactHash} from '../lib/talent/network/index.ts';
// Synthetic contacts must use a fixture key even when prebuild runs in production mode.
// Never depend on, or change, the deployed application's contact pepper.
const previousPepper=process.env.TALENT_CONTACT_PEPPER;
process.env.TALENT_CONTACT_PEPPER='qa-only-network-unit-fixture-pepper-2026';
after(()=>{if(previousPepper===undefined)delete process.env.TALENT_CONTACT_PEPPER;else process.env.TALENT_CONTACT_PEPPER=previousPepper;});
const now=new Date('2026-11-03T12:00:00Z');
let n=0;const id=()=>'c'+(++n);
const src={id:'s1',kind:'authorized_list',name:'Feria CDMX',origin:'event_signup',legal_basis:'consent',evidence:'Formulario firmado feria 2026',owner:'u1',approved:true,expires_at:'2027-11-01T00:00:00Z'};
const rows=[
 {name:'Ana',email:'Ana@Mail.com ',phone:'+52 55 1234 5678',skills:'React, SQL',consent_evidence:'form-1',consent_purposes:'contact,talent_pool,share_with_partner',gender:'F',age:30},
 {name:'Ana B',email:'ana@mail.com',skills:'Python',consent_evidence:'form-2'},
 {name:'Beto',phone:'5512345678',skills:'Go',consent_evidence:'form-3'},
 {name:'Sin consentimiento',email:'x@y.com',skills:'SQL'},
 {name:'Sin contacto',skills:'SQL',consent_evidence:'form-4'}];
test('verified import dedupes by consented contact, rejects missing consent and strips protected attributes',()=>{
 const r=verifyImport(src,rows,[],new Set(),id,now);
 assert.equal(r.created.length,1);
 assert.equal(r.merged.length,2);
 assert.deepEqual(r.rejected.map(x=>x.reason).sort(),['NO_CONSENT_EVIDENCE','NO_CONTACT']);
 assert.deepEqual(r.stripped_fields.sort(),['age','gender']);
 assert.deepEqual(r.created[0].skills.sort(),['go','python','react','sql']);
 assert.equal(r.created[0].attributes,undefined);
});
test('unauthorized or scraped sources are refused',()=>{
 assert.equal(validateSource({...src,origin:'LinkedIn scraping'},now).ok,false);
 assert.equal(validateSource({...src,evidence:''},now).ok,false);
 assert.equal(validateSource(src,now).ok,true);
 const r=verifyImport({...src,approved:false},rows,[],new Set(),id,now);
 assert.equal(r.created.length,0);assert.ok(r.rejected.every(x=>x.reason==='SOURCE_NOT_AUTHORIZED'));
});
test('suppression list blocks re-import',()=>{
 const r=verifyImport(src,[rows[0]],[],new Set([contactHash('ana@mail.com')]),id,now);
 assert.equal(r.created.length,0);assert.equal(r.suppressed,1);
});
test('CV/assessment reuse and partner sharing require explicit consent',()=>{
 assert.throws(()=>grantConsent('reuse_cv','legitimate_interest_reviewed','memo-legal',now),/EXPLICIT_CONSENT_REQUIRED/);
 const c={id:'r',display_name:'R',email_hash:'h',phone_hash:null,skills:['sql'],source:'rediscovery',source_id:'s',status:'prospect',consents:[grantConsent('talent_pool','consent','ok-1',now)]};
 const [hit]=rediscover([c],['sql'],now);
 assert.equal(hit.can_reuse_cv,false);assert.equal(hit.can_reuse_assessment,false);
});
test('search is skill-based and refuses protected attributes',()=>{
 const pool=verifyImport(src,rows,[],new Set(),id,now).created;
 assert.throws(()=>searchTalent(pool,{skills:['sql'],gender:'F'},now),/PROTECTED_ATTRIBUTE/);
 assert.throws(()=>searchTalent(pool,{skills:['sql'],age:30},now),/PROTECTED_ATTRIBUTE/);
 assert.throws(()=>searchTalent(pool,{skills:['sql'],city:'x'},now),/UNKNOWN_FILTER/);
 const hits=searchTalent(pool,{skills:['SQL','react']},now);
 assert.equal(hits.length,1);assert.equal(hits[0].score,100);
 assert.ok(!('attributes' in hits[0])&&!('email_hash' in hits[0]));
 assert.equal(passiveRadar(pool,['go','rust'],now).length,1);
});
test('partner scope is bounded by skills, consent and expiry; denials are audited',()=>{
 const net=new TalentNetwork(()=>now);
 net.candidates=verifyImport(src,rows,[],new Set(),id,now).created;
 const p={id:'p1',name:'Partner',scopes:['share_with_partner'],allowed_skills:['sql','react'],expires_at:'2027-01-01T00:00:00Z',active:true};
 const r=net.partnerSearch(p,{skills:['sql']});
 assert.deepEqual(r[0].skills.sort(),['react','sql']);
 assert.ok(!('display_name' in r[0]));
 assert.throws(()=>net.partnerSearch(p,{skills:['python']}),/OUT_OF_SCOPE/);
 assert.throws(()=>net.partnerSearch({...p,expires_at:'2026-01-01T00:00:00Z'},{skills:['sql']}),/PARTNER_SCOPE/);
 assert.equal(net.audit.filter(e=>e.action==='partner_denied').length,2);
});
test('revocation stops contact, cancels human follow-ups and is audited with tamper detection',()=>{
 const net=new TalentNetwork(()=>now);
 net.candidates=verifyImport(src,rows,[],new Set(),id,now).created;
 const c=net.candidates[0];
 net.tasks.push(planOutreach(c,'u1','email','Presentar vacante','2026-11-03T12:00:00Z','t1',now));
 assert.equal(dueReminders(net.tasks,net.candidates,now).length,1);
 net.view('u1',c.id);
 net.revoke('u1',c.id,'contact');
 assert.equal(hasConsent(c,'contact',now),false);
 assert.equal(net.tasks[0].status,'cancelled');
 assert.throws(()=>planOutreach(c,'u1','email','x','2026-11-04T00:00:00Z','t2',now),/NO_CONTACT_CONSENT/);
 net.suppress('u1',c.id);
 assert.equal(net.view('u1',c.id),null);
 assert.equal(net.suppression.has(contactHash('ana@mail.com')),true);
 assert.deepEqual(net.audit.map(e=>e.action),['view','consent_withdrawn','suppressed','view']);
 assert.equal(verifyAudit(net.audit),true);
 net.audit[1].subject='other';assert.equal(verifyAudit(net.audit),false);
});
test('consent expiry, referral and invitation flow require the person to act',()=>{
 const c={id:'e',display_name:'E',email_hash:'h',phone_hash:null,skills:[],source:'alumni',source_id:'s',status:'prospect',consents:[grantConsent('contact','consent','ok-1',now,10)]};
 assert.equal(expiringConsents([c],30,now).length,1);
 assert.equal(hasConsent(c,'contact',new Date('2026-11-20T00:00:00Z')),false);
 assert.equal(acceptReferral({referrer:'u',candidate_name:'X',referee_confirmed:false,evidence:''}).contactable,false);
 const inv=inviteToApply(c,'tok',now);assert.equal(inv.status,'invited');
 assert.throws(()=>acceptInvitation(inv,'bad',now),/INVITATION_INVALID/);
 assert.equal(acceptInvitation(inv,'tok',now).status,'candidate');
});
test('admin sourcing page is mobile friendly and accessible',()=>{
 const page=readFileSync(new URL('../app/admin/talent/sourcing/page.tsx',import.meta.url),'utf8');
 assert.match(page,/minmax\(min\(100%/);
 assert.match(page,/<label/);assert.match(page,/aria-/);
 assert.doesNotMatch(page,/gender|ethnicity|birth/i);
});
import {contactPepper,invitationUsable,validInvitationToken,invitationHash} from '../lib/talent/network/index.ts';
test('production requires a strong contact pepper',()=>{
 assert.throws(()=>contactPepper({NODE_ENV:'production'}),/PEPPER_REQUIRED/);
 assert.equal(contactPepper({NODE_ENV:'production',TALENT_CONTACT_PEPPER:'x'.repeat(32)}),'x'.repeat(32));
});
test('invitation tokens are hashed, shaped and expire',()=>{
 assert.equal(validInvitationToken('a'.repeat(32)),true);assert.equal(validInvitationToken('a<b'),false);
 assert.notEqual(invitationHash('a'.repeat(32)),'a'.repeat(32));
 assert.equal(invitationUsable({status:'invited',invitation_expires_at:'2026-11-10T00:00:00Z'},now),true);
 assert.equal(invitationUsable({status:'invited',invitation_expires_at:'2026-11-01T00:00:00Z'},now),false);
 assert.equal(invitationUsable({status:'candidate',invitation_expires_at:'2026-11-10T00:00:00Z'},now),false);
});
test('public invitation page is mobile friendly and admin manages partners',()=>{
 const pub=readFileSync(new URL('../app/(public)/talento/invitacion/page.tsx',import.meta.url),'utf8');
 assert.match(pub,/aria-live/);assert.match(pub,/<Button type="submit">/);assert.match(pub,/index:false/); // Button de app/ui garantiza 44 px de alto táctil
 const admin=readFileSync(new URL('../app/admin/talent/sourcing/page.tsx',import.meta.url),'utf8');
 assert.match(admin,/create_partner/);assert.match(admin,/<legend>/);
});
