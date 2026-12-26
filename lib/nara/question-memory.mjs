/**
 * Privacy boundary for Nara's question memory.
 *
 * Only questions that (1) already passed assessNaraInput + publicOnlyQuestionSafe
 * and (2) Nara could not answer, or answered with low confidence, are remembered,
 * and only AFTER this redaction: no names, e-mails, numbers, links or identifiers.
 * The stored form is plain lowercase letters and spaces. There is no user id, no
 * tenant and no timestamp finer than a day (see the migration).
 */
import {normalizeText} from './site-brain.mjs';
import {MEMORY_PUBLIC_WORDS} from './memory-vocabulary.mjs';

export const MEMORY_RETENTION_DAYS=90;
export const MEMORY_MAX_LENGTH=140;
export const MEMORY_MIN_WORDS=3;
export const PLACEHOLDERS=Object.freeze({email:'xcorreox',number:'xnumerox',link:'xenlacex',id:'xidx',name:'xnombrex'});
const PLACEHOLDER_SET=new Set(Object.values(PLACEHOLDERS));

// Capitalized words that are NOT personal names: product, platform and generic terms.
const PUBLIC_CAPITALIZED=new Set(('garciloga nara prisma talent academy academia time off tracking pro enterprise starter free android ios iphone ipad chrome safari edge '+
  'wifi wi fi qr rh gps csv pdf stripe pocket orbit harkat headhunting mexico méxico lft imss sat hr hrbp one on skillproof growthplan growth suite faro clock in out '+
  'cv star api apk url ia ai sandbox soporte ayuda').split(' '));
// Words that may open a sentence without being a name.
const OPENERS=new Set(('como donde que cual cuales quien quienes cuando cuanto cuantos cuanta cuantas por para puedo puede podemos se hay existe existen tengo tiene tienen '+
  'necesito quiero me mi mis el la los las un una es son si no a en con de del al y o hola buenos buenas hey sera seria cuenta '+
  'olvide perdi olvido pido pedi solicito checo registro firmo descargo subo cambio apruebo abro uso donde').split(' '));
// Unknown tokens can be lowercase personal/company names too. Only reviewed public
// vocabulary and generic language survive. Novel vocabulary requires owner review.
const SAFE_WORDS=new Set([...MEMORY_PUBLIC_WORDS,...OPENERS,...PUBLIC_CAPITALIZED,
  ...'apago apagas apagar desactivo desactivar alertas cancelo cancelar capital'.split(' ')]);
const INTRODUCES_NAME=/\b(?:me llamo|mi nombre es|mi apellido es|soy|llamame|nombre:)\s+[^\s,.;:!?¿¡]+(?:\s+[^\s,.;:!?¿¡]+)?/gi;

const EMAIL=/[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}/g;
const LINK=/\b(?:https?:\/\/|www\.)\S+|\b[a-z0-9.-]+\.(?:com|mx|net|org|io|app|dev|gob)(?:\/\S*)?\b/gi;
const UUID=/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const LONG_ID=/\b(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{12,}\b/g;      // tokens, folios, hashes
const MIXED_CODE=/\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{6,}\b/g; // CURP/RFC/NSS-like codes
const NUMBER=/[+]?\d[\d\s().-]*/g;

/**
 * @param {unknown} question Raw text that already passed assessNaraInput.
 * @returns {{storable:boolean,text:string,redactions:string[]}}
 */
export function redactQuestionForMemory(question){
  if(typeof question!=='string'||!question.trim()||question.length>280)return {storable:false,text:'',redactions:[]};
  const redactions=[];
  const mark=(kind,placeholder)=>match=>{redactions.push(kind);return ' '+placeholder+' ';};
  let raw=question
    .replace(EMAIL,mark('email',PLACEHOLDERS.email))
    .replace(UUID,mark('id',PLACEHOLDERS.id))
    .replace(LINK,mark('link',PLACEHOLDERS.link))
    .replace(INTRODUCES_NAME,(m)=>{redactions.push('name');return ' '+PLACEHOLDERS.name+' ';})
    .replace(MIXED_CODE,mark('id',PLACEHOLDERS.id))
    .replace(LONG_ID,mark('id',PLACEHOLDERS.id))
    .replace(NUMBER,mark('number',PLACEHOLDERS.number));
  // Capitalized words that are not product vocabulary are treated as names.
  const words=raw.replace(/[¿?¡!]/g,' ').split(/\s+/).filter(Boolean);
  const kept=words.map((word,index)=>{
    const bare=word.replace(/^[^\p{L}]+|[^\p{L}]+$/gu,'');
    if(!bare||PLACEHOLDER_SET.has(bare))return word;
    const lower=normalizeText(bare);
    if(PUBLIC_CAPITALIZED.has(lower))return word;
    const capitalized=/^\p{Lu}/u.test(bare);
    const acronym=bare.length<=4&&bare===bare.toUpperCase();
    if(acronym)return word;
    if(index===0){
      // First word: only openers, verbs and stopwords are safe; anything else may be a name.
      return capitalized&&!OPENERS.has(lower)?(redactions.push('name'),PLACEHOLDERS.name):word;
    }
    return capitalized?(redactions.push('name'),PLACEHOLDERS.name):word;
  });
  let text=normalizeText(kept.join(' '));
  text=text.split(' ').map(word=>{
    if(SAFE_WORDS.has(word)||PLACEHOLDER_SET.has(word))return word;
    redactions.push('unknown');return PLACEHOLDERS.id;
  }).join(' ');
  // normalizeText may have turned stray symbols into spaces; digits can never survive.
  text=text.replace(/\d+/g,' '+PLACEHOLDERS.number+' ').replace(/\s+/g,' ').trim();
  // Collapse repeated placeholders.
  text=text.replace(new RegExp('\\b('+[...PLACEHOLDER_SET].join('|')+')(?:\\s+\\1)+\\b','g'),'$1');
  const tokens=text.split(' ').filter(Boolean);
  const real=tokens.filter(t=>!PLACEHOLDER_SET.has(t));
  const storable=text.length>0&&text.length<=MEMORY_MAX_LENGTH&&/^[a-z ]+$/.test(text)&&
    tokens.length>=MEMORY_MIN_WORDS&&real.length>=2&&(tokens.length-real.length)/tokens.length<=0.4;
  return {storable,text:storable?text:'',redactions:[...new Set(redactions)]};
}

/** Which unanswered/uncertain outcomes are remembered. Never successful answers. */
export function memoryReason(answer,confidence){
  if(!answer)return null;
  if(answer.status==='insufficient_evidence')return 'sin_respuesta';
  if(answer.status==='grounded_excerpt'&&confidence?.level==='low')return 'baja_confianza';
  return null;
}
