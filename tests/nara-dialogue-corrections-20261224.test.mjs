import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContextScope} from '../scripts/lib/nara-context-scope-v51.mjs';
import {createMultiIntent} from '../scripts/lib/nara-multi-intent-v53.mjs';
import {createLinguisticGate} from '../scripts/lib/nara-linguistic-gate-v54.mjs';
import {createClarificationFlow} from '../scripts/lib/nara-clarification-v50.mjs';
import {createIntegratedDialogue} from '../scripts/lib/nara-integrated-dialogue-v52.mjs';
import {createIntentFilter} from '../scripts/lib/nara-intent-filter-v49.mjs';
import {assessNaraInput as assessInput} from '../lib/nara-input-safety.mjs';
import {publicOnlyQuestionSafe as publicOnly} from '../lib/nara/site-question-scope.mjs';

// Phrases outside the frozen sets, with an empty documentary lane: only the classification is under test.
const composer=JSON.parse(readFileSync(new URL('../docs/nara/answers-v11-candidate.json',import.meta.url),'utf8'));
const review=()=>({id:'nara-review-lanes-v48',answer:null,productionApproved:false,requiresLiveSourceCheck:true,requiresIndependentReview:true,neuralUsed:false,automaticPromotion:false,automaticLearning:false,actions:[],original:[],additional:[]});
const filter=createIntentFilter({composer,assessInput,publicOnly,review});
const scope=createContextScope({composer,filter,assessInput,publicOnly});
const multi=createMultiIntent({scope,assessInput,publicOnly});
const gate=createLinguisticGate({composer,multi,assessInput,publicOnly});
const admitted=status=>['single_review','multi_review'].includes(status);

test('an unknown verb after a conjunction asks for clarification',()=>{
 for(const q of ['¿Cómo veo mi asistencia y pinto una pared?','¿Dónde consulto mis documentos y además vendo un coche?','¿Cómo solicito vacaciones y reparar la lavadora?'])
  assert.equal(admitted(multi(q).status),false,q);
});
test('known verbs and noun pairs are not mistaken for unknown verbs',()=>{
 for(const q of ['¿Cómo solicito vacaciones y reviso mis documentos?','¿Dónde veo las notificaciones y avisos?'])assert.equal(admitted(multi(q).status),true,q);
});
test('documented pairs are admitted only when nothing follows them',()=>{
 for(const q of ['¿Dónde configuro QR y ubicación?','¿Cómo asigno sucursal y departamento?'])assert.equal(admitted(gate(q).status),true,q);
 for(const q of ['¿Cómo configuro QR y ubicación de mi vecino?','¿Cómo asigno sucursal y departamento pero lavo un coche?'])assert.equal(admitted(gate(q).status),false,q);
});
test('own billing asks for confirmation; other questions keep their route',()=>{
 const ask=question=>createIntegratedDialogue({composer,scope,createClarificationFlow,assessInput,publicOnly,session:'synthetic_check',clock:()=>1000}).dispatch({kind:'question',question}).status;
 assert.equal(ask('¿Dónde se gestiona la facturación de nuestra empresa?'),'billing_confirmation_required');
 assert.equal(ask('¿Dónde se administra la facturación de una organización?'),'documentary_review_only');
 assert.equal(ask('¿Cómo solicito horas extra?'),'documentary_review_only');
});
