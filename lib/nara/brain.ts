/**
 * Nara's brain interface (Layer 2) and its default engine (Layer 1).
 *
 * Contract: the route, the UI and the usage guides only know `NaraBrain`
 * (entender → responder → aprender). The engine behind it can be replaced later
 * by a more advanced Garciloga-owned one (for example a model trained only on
 * public Garciloga content and hosted on Garciloga infrastructure) with
 * `setBrain()`, without touching the route, the UI or the guides.
 *
 * An optional Garciloga-owned neural ranker is now implemented; it is not a generative model.
 * The default engine remains Layer 1: statistical
 * retrieval + rules over public Garciloga pages. It never calls an outside
 * provider, and `aprender` only RETURNS what could be remembered; persisting it
 * is the memory store's job (lib/nara/memory-store.ts).
 */
import type {SiteAnswer} from './site-retrieval-v2.mjs';
import type {SiteDocument} from './site-brain.mjs';
import {evidenceConfidence,lexicalTokens,searchTerms,siteAnswerTrained} from './site-retrieval-v2.mjs';
import {normalizeText,siteUrl} from './site-brain.mjs';
import {neuralEnabled,runNeuralRetrieval,NEURAL_MODEL_ID,NEURAL_WEIGHTS_HASH} from './neural-runtime.mjs';
import {assessNaraInput} from '../nara-input-safety.mjs';
import {publicOnlyQuestionSafe} from './site-question-scope.mjs';
import {memoryReason,redactQuestionForMemory,type MemoryReason} from './question-memory.mjs';
import {describeKnowledge,selfKnowledgeIntent,type FeedbackSummary,type IndexSummary} from './self-knowledge.mjs';
import {
  NARA_IDENTITY_VERSION,NARA_DISCLOSURE,NARA_SHORT_DISCLOSURE,derivar,noSe,ofrecerAlternativas,
  pareceReglaDeEmpresa,presentacion,razonDeDerivacion,saludo,type Alternative
} from './identity.ts';

export type Intencion='saludo'|'identidad'|'autoconocimiento_sabes'|'autoconocimiento_no_sabes'|'consulta';

export type Entendimiento={
  /** Question as typed (already length-checked by the route). */
  pregunta:string;
  normalizada:string;
  intencion:Intencion;
  /** Terms for the index search (question words plus approved synonyms). */
  terminos:string[];
  /** The question asks for a rule that each company defines. */
  reglaDeEmpresa:boolean;
};

export type ConocimientoPropio={index:IndexSummary;feedback:FeedbackSummary;gaps:{text:string;times:number}[]};

export type ContextoRespuesta={
  entendimiento:Entendimiento;
  /** Public pages found for `entendimiento.terminos`. Empty for non-"consulta" intents. */
  paginas:readonly SiteDocument[];
  /** Own-index summary, only needed for the self-knowledge intents. */
  conocimiento?:ConocimientoPropio;
};

export type RespuestaNara=Omit<SiteAnswer,'answerMode'|'engine'>&{
  engine:string;
  answerMode?:SiteAnswer['answerMode']|'identity'|'self_knowledge';
  kind:Intencion;
  neural?:{model:string;weightsHash:string;proposalAccepted:boolean;reason:string};
  confidence:{level:'none'|'low'|'moderate';basis:string}|null;
  nara:{
    identityVersion:string;
    disclosure:string;
    shortDisclosure:string;
    framing:{
      /** Fixed, honest "I don't know" wording (abstentions only). */
      noSe?:string;
      alternatives?:Alternative[];
      alternativesText?:string;
      handoff?:{reason:string;message:string;ticketPath:string};
    };
  };
};

export type Retroalimentacion=
  |{tipo:'voto';fuente:string|null;sirvio:boolean}
  |{tipo:MemoryReason;pregunta:string};

export type EfectoAprendizaje={
  aceptado:boolean;
  razon?:'fuente_invalida'|'pregunta_no_permitida'|'no_redactable';
  /** What may be persisted. Contains no user id, tenant, name or raw text. */
  guardar?:{kind:'voto';fuente:string;sirvio:boolean}|{kind:'pregunta';texto:string;motivo:MemoryReason};
};

export interface NaraBrain{
  readonly id:string;
  readonly version:string;
  entender(pregunta:string):Entendimiento;
  responder(contexto:ContextoRespuesta):RespuestaNara;
  aprender(retroalimentacion:Retroalimentacion):EfectoAprendizaje;
}

const ENGINE_ID='garciloga-native-statistical-v2';
const GREETING=/^(?:hola|holi|hey|buenas?|buen(?:os|as) (?:dias|tardes|noches)|que tal|saludos)(?: nara)?$/;
const WHO_ARE_YOU=/\b(?:quien eres|que eres|como te llamas|cual es tu nombre|eres una persona|eres (?:una )?(?:ia|inteligencia artificial|robot|bot)|eres humana?o?|quien te (?:creo|hizo|desarrollo)|de quien eres|que modelo (?:eres|usas)|usas (?:chatgpt|openai|gpt|gemini|claude))\b/;
export const NO_SOURCE='none';


function alternativesFor(question:Entendimiento,pages:readonly SiteDocument[]):Alternative[]{
  const wanted=new Set(lexicalTokens(question.pregunta));
  if(!wanted.size)return [];
  return pages.map(page=>{
    const title=(page.title||'').split(' · ')[0];
    const overlap=lexicalTokens(title).filter(token=>wanted.has(token)).length;
    return {title,url:page.url,overlap};
  }).filter(item=>item.overlap>0&&item.title)
    .sort((a,b)=>b.overlap-a.overlap||a.title.localeCompare(b.title,'es'))
    .filter((item,index,all)=>all.findIndex(other=>other.url===item.url)===index)
    .slice(0,3).map(({title,url})=>({title,url}));
}

const base=(kind:Intencion,over:Partial<RespuestaNara>&Pick<RespuestaNara,'answer'>):RespuestaNara=>({
  status:'grounded_excerpt',sources:[],engine:ENGINE_ID,generative:false,
  learning:{passages:0,vocabulary:0},kind,confidence:null,
  nara:{identityVersion:NARA_IDENTITY_VERSION,disclosure:NARA_DISCLOSURE,shortDisclosure:NARA_SHORT_DISCLOSURE,framing:{}},
  ...over
});

function respondWithRetrieval(
  {entendimiento,paginas,conocimiento}:ContextoRespuesta,
  retrieve:(pages:readonly SiteDocument[],question:string)=>SiteAnswer=siteAnswerTrained
):RespuestaNara{
    switch(entendimiento.intencion){
      case 'saludo':return base('saludo',{answer:saludo(),answerMode:'identity'});
      case 'identidad':return base('identidad',{answer:presentacion(),answerMode:'identity'});
      case 'autoconocimiento_sabes':
      case 'autoconocimiento_no_sabes':{
        const kind=entendimiento.intencion==='autoconocimiento_sabes'?'sabes':'no_sabes';
        if(!conocimiento)return base(entendimiento.intencion,{
          status:'insufficient_evidence',answer:'No pude consultar mi índice en este momento. Inténtalo de nuevo en unos minutos.',
          answerMode:undefined
        });
        const described=describeKnowledge(kind,conocimiento);
        return base(entendimiento.intencion,{answer:described.answer,answerMode:'self_knowledge'});
      }
      default:{
        const answer=retrieve(paginas,entendimiento.pregunta);
        const confidence=evidenceConfidence(answer);
        const framing:RespuestaNara['nara']['framing']={};
        const razon=razonDeDerivacion({
          status:answer.status,confidenceLevel:confidence.level,companyPolicy:entendimiento.reglaDeEmpresa
        });
        if(answer.status!=='grounded_excerpt'){
          framing.noSe=noSe();
          framing.alternatives=alternativesFor(entendimiento,paginas);
          framing.alternativesText=ofrecerAlternativas(framing.alternatives);
        }
        if(razon)framing.handoff=derivar(razon);
        return {...answer,kind:'consulta',confidence,
          nara:{identityVersion:NARA_IDENTITY_VERSION,disclosure:NARA_DISCLOSURE,shortDisclosure:NARA_SHORT_DISCLOSURE,framing}};
      }
    }
}

export const statisticalBrain:NaraBrain={
  id:'garciloga-statistical-rules',
  version:'1.0.0',

  entender(pregunta){
    const normalizada=normalizeText(pregunta);
    let intencion:Intencion='consulta';
    if(GREETING.test(normalizada))intencion='saludo';
    else if(WHO_ARE_YOU.test(normalizada))intencion='identidad';
    else{
      const own=selfKnowledgeIntent(normalizada);
      if(own==='sabes')intencion='autoconocimiento_sabes';
      else if(own==='no_sabes')intencion='autoconocimiento_no_sabes';
    }
    return {
      pregunta,normalizada,intencion,
      terminos:intencion==='consulta'?searchTerms(pregunta).slice(0,20):[],
      reglaDeEmpresa:pareceReglaDeEmpresa(normalizada)
    };
  },

  responder(contexto){return respondWithRetrieval(contexto);},

  aprender(feedback){
    if(feedback.tipo==='voto'){
      if(feedback.fuente===null||feedback.fuente===NO_SOURCE)
        return {aceptado:true,guardar:{kind:'voto',fuente:NO_SOURCE,sirvio:feedback.sirvio===true}};
      const canonical=siteUrl(feedback.fuente);
      if(!canonical||canonical!==feedback.fuente)return {aceptado:false,razon:'fuente_invalida'};
      return {aceptado:true,guardar:{kind:'voto',fuente:canonical,sirvio:feedback.sirvio===true}};
    }
    // Same gates as the route: only questions that were allowed in, and only redacted text is kept.
    if(!assessNaraInput(feedback.pregunta).allowed||!publicOnlyQuestionSafe(feedback.pregunta))
      return {aceptado:false,razon:'pregunta_no_permitida'};
    const redacted=redactQuestionForMemory(feedback.pregunta);
    if(!redacted.storable)return {aceptado:false,razon:'no_redactable'};
    return {aceptado:true,guardar:{kind:'pregunta',texto:redacted.text,motivo:feedback.tipo}};
  }
};

export const neuralBrain:NaraBrain={
  ...statisticalBrain,id:'garciloga-own-neural-ranker',version:'1.0.0',
  responder(contexto){
    if(contexto.entendimiento.intencion!=='consulta')return statisticalBrain.responder(contexto);
    const result=runNeuralRetrieval(contexto.paginas,contexto.entendimiento.pregunta);
    const reply=respondWithRetrieval(contexto,()=>result.answer);
    return {...reply,engine:'garciloga-native-neural-ranker-v1',
      neural:{model:NEURAL_MODEL_ID,weightsHash:NEURAL_WEIGHTS_HASH,proposalAccepted:result.accepted,reason:result.reason}};
  }
};

let active:NaraBrain=statisticalBrain;
/** The brain the route uses. Replaceable (Layer 2) without touching route, UI or guides. */
export const getBrain=():NaraBrain=>active===statisticalBrain&&neuralEnabled()?neuralBrain:active;
export function setBrain(brain:NaraBrain):void{
  if(!brain||typeof brain.entender!=='function'||typeof brain.responder!=='function'||typeof brain.aprender!=='function')
    throw new Error('INVALID_NARA_BRAIN');
  active=brain;
}
export const resetBrain=():void=>{active=statisticalBrain;};
export {memoryReason};
