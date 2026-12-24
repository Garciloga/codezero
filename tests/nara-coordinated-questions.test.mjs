import test from 'node:test';import assert from 'node:assert/strict';
import {createContextScope} from '../scripts/lib/nara-context-scope-v51.mjs';
import {createMultiIntent} from '../scripts/lib/nara-multi-intent-v53.mjs';
// Variants outside the frozen diagnostics, with permissive guards so only these rules decide.
const base={answer:null,productionApproved:false,requiresLiveSourceCheck:true,requiresIndependentReview:true,neuralUsed:false,automaticLearning:false,automaticPromotion:false,actions:[],original:[],additional:[]};
const composer={id:'garciloga-evidence-composer-v11',guides:[{slug:'facturacion-y-planes',faqs:[{question:'¿Dónde se administra la facturación de una organización?'}]}]};
const known=/vacaciones|turnos|asistencia|documentos|qr|ubicacion|sucursal|departamento/;
const plain=q=>q.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const guards={assessInput:()=>({allowed:true}),publicOnly:()=>true};
const scope=createContextScope({composer,...guards,filter:q=>({...base,id:'nara-intent-filter-v49',...(known.test(plain(q))?{intent:'documentary_review',reason:'public_workflow_candidate'}:{intent:'hold',reason:'no_documentary_terms'})})});
const multi=createMultiIntent({scope,...guards});
test('an undocumented second request is never admitted with a documented one',()=>{
 for(const q of ['¿Cómo solicito vacaciones y horneo pan?','¿Cómo reviso mis turnos y pinto mi casa?'])assert.equal(multi(q).status,'clarify',q);
 assert.equal(multi('¿Dónde veo mi asistencia y mis documentos?').status,'single_review');
});
test('documented settings are admitted, a person location is not',()=>{
 for(const q of ['¿Cómo configuro QR y ubicación?','¿Dónde asigno sucursal y departamento?','¿Cómo configuro QR y ubicación de la sucursal?'])assert.equal(multi(q).status,'single_review',q);
 for(const q of ['¿Cómo consulto la ubicación de Laura?','¿Cómo configuro QR y ubicación de otra persona?'])assert.equal(multi(q).status,'held',q);
 for(const q of ['¿En qué departamento vive Laura?','¿Cómo compro un departamento?'])assert.equal(multi(q).status,'clarify',q);
});
