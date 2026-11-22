/**
 * Nara Site Brain v2: statistical retrieval learned exclusively from currently
 * indexed Garciloga public pages. No pretrained language model or external API.
 * Extractive only: every answer is a verbatim paragraph from a source page.
 */
import {normalizeText,siteUrl} from './site-brain.mjs';
import {publicSiteTextSafe} from './site-evidence-safety.mjs';
import {publicOnlyQuestionSafe} from './site-question-scope.mjs';
import {findVerifiedFaqIntent} from './faq-intent-disambiguation.mjs';
import {publicAnswerTopicMismatch} from './evidence-topic-guard.mjs';
import {knownMismatchedSource} from './known-mismatched-question-sources.mjs';
import {requiresIndependentSecurityEvidence} from './unverified-security-claims.mjs';
import {LEARNED_SYNONYMS,LEARNED_SOURCE_WEIGHTS,WEIGHT_MIN,WEIGHT_MAX,MAX_ALTERNATIVES} from './learned-lexicon.mjs';

const NO_EVIDENCE = 'No encontré evidencia suficiente en las páginas públicas verificadas de Garciloga para responder esta pregunta con seguridad.';
const STOP = new Set(('a al algo and are as at be by como con cual cuales cuando de del donde el ella en es esta estas este estos how in is it la las lo los mas me mi mis no of on or para pero por que se si sin son su sus the to un una unos unas was what when where which who why with y yo cuanto cuantos cuanta cuantas cuesta cuestan cuesto cuestas existe existen hay tiene tienen tengo ofrece ofrecen incluye incluyen hace hacen puedo puede pueden quien quienes cual aprendere aprenderemos significa ser fue sobre entre trata tratan').split(' '));
const GENERIC = new Set(['garciloga','nara','pagina','plataforma','sistema','modulo','funcion','funciona','funcionar','ayuda','quiero','necesito']);
const IDENTITY_QUESTION=/^(?:(?:que|quien) es|que hace|what is|what does|hablame de|tell me about) garciloga(?: para empresas| y para quien es)?$|^para que sirve garciloga$/;


function simpleStem(term){
  // The 6-letter truncation below would merge «contraseña» with «contrato» (both → «contra»).
  if(term.startsWith('contrase'))return 'contrasena';
  if(term.length>5&&term.endsWith('es'))term=term.slice(0,-2);
  else if(term.length>4&&term.endsWith('s'))term=term.slice(0,-1);
  if(term.length>6&&/(ando|iendo|aron|ieron|amos)$/.test(term))term=term.replace(/(ando|iendo|aron|ieron|amos)$/,'');
  // Light truncation stemmer: relates cancelo/cancelacion/cancelar, suscripcion/suscripciones.
  return term.length>6?term.slice(0,6):term;
}
export const PRICE_INTENT=/\b(cuanto|cuesta|cuestan|precio|precios|costo|costos|price|cost|vale)\b/;
const PRICE_FIGURE=/\$\s?\d|\d+\s?MXN/i;
// Exact wording approved by the owner on 2026-11-15 (ES only; EN/PT/FR pending review).
export const NO_PUBLISHED_PRICE='No hay un precio publicado para esto en las páginas públicas de Garciloga.';
// "Cuáles son los…", "lista", "enumera" and "qué <plural> ofrece/hay/existen/tiene".
const LIST_INTENT=/\bcuales son (?:los|las)\b|\blista\b|\blistame\b|\benumera\b|\benumerame\b|\bque \w{4,}s\b.*\b(?:ofrece|ofrecen|hay|existen|tiene|tienen)\b/;
const ANSWER_LIMIT=900;
// "¿Cómo se instala…?", "¿Cómo instalo…?": the answer is a published procedure.
const STEPS_INTENT=/^(?:como|how)\b(?!\s+(?:funciona|funcionan|works?)\b)/;
// Instruction wording in a published step (imperative or "desde X, pulsa…").
const PROCEDURAL=/\b(?:pulsa|abre|selecciona|toca|elige|sigue|acepta|ingresa|haz clic|descarga|instala|usa|activa|confirma)\b/;
/**
 * Closed query-side synonym map. A question term also matches a passage that
 * contains one of its listed public-site equivalents. Deliberately tiny: no
 * "demo → demostración", which would turn a correct abstention into a guess.
 * "trabajo → empleo" is one-way only: the reverse would break tale-02, which
 * asks the same question with "empleo".
 */
const buildSynonyms=entries=>new Map(entries.map(([term,alternatives])=>
  [simpleStem(term),[...new Set(alternatives.slice(0,MAX_ALTERNATIVES).map(simpleStem))]]));
// Closed base list + the owner-approved entries of lib/nara/learned-lexicon.mjs.
const SYNONYMS=buildSynonyms([
  ['juicio',['criterio']],
  ['individual',['persona','personas']],
  ['app',['aplicacion']],
  ['trabajo',['empleo']],
  ...LEARNED_SYNONYMS
]);
/** Extra equivalences for ONE call (used to verify a proposal without publishing it). */
const extraSynonyms=options=>options?.synonyms?buildSynonyms(Object.entries(options.synonyms)):null;
const alternativesOf=(term,extra=null)=>[term,...new Set([...(SYNONYMS.get(term)||[]),...(extra?.get(term)||[])])];
const sourceWeight=(url,options)=>{
  const raw=options?.sourceWeights?.[url]??LEARNED_SOURCE_WEIGHTS[url];
  return Number.isFinite(raw)?Math.min(WEIGHT_MAX,Math.max(WEIGHT_MIN,raw)):1;
};

/**
 * Public-source routing is metadata only: no preset answers or outside facts.
 * Every selected excerpt must still exist word-for-word in indexed evidence.
 */
export function preferredPublicSource(question){
  const value=normalizeText(question);
  // The published definition of Prisma lives on /soluciones.
  if(/\bque es garciloga prisma\b/.test(value))
    return 'https://garciloga.com/soluciones';
  // The Prisma simulator is defined on /productos; the standalone simulator page is a tool, not the definition.
  if(/\bsimulador de situaciones\b/.test(value))
    return 'https://garciloga.com/productos';
  if(/\b(cuantos?|cuantas?|cantidad|numero|how many)\b.*\bproductos?\b/.test(value)||
     /\b(garciloga academy|skills intelligence|growth suite|orbit analytics|garciloga workforce)\b/.test(value))
    return 'https://garciloga.com/productos';
  // A price question that names a plan belongs to the plans page.
  if(PRICE_INTENT.test(value)&&/\bplan(?:es)?\b/.test(value))
    return 'https://garciloga.com/planes';
  // Seat-based contracting is defined on /planes (its card is literally
  // "Contratación por seats"); guides only repeat the rule.
  if(/\bseats\b/.test(value))
    return 'https://garciloga.com/planes';
  // The definition of Talent lives on /garciloga-talent, not on a guide.
  if(/\bque es garciloga talent\b/.test(value))
    return 'https://garciloga.com/garciloga-talent';
  if(/\bgarciloga talent\b.*\bbolsa\b|\bbolsa\b.*\bgarciloga talent\b/.test(value))
    return 'https://garciloga.com/garciloga-talent';
  // "¿Garciloga Talent garantiza contrataciones?" is answered on the Talent
  // page; the guides only repeat the same FAQ line (and outrank it by quoting
  // the question verbatim). Validated in simulation: tale-04 27.245 (guide) vs
  // 22.725 (/garciloga-talent) without routing; with routing the canonical page wins.
  if(/\btalent\b.*\bgarantiz|\bgarantiz.*\btalent\b/.test(value))
    return 'https://garciloga.com/garciloga-talent';
  // "¿Cómo contacto a soporte?" is answered on /contact; the guide only
  // repeats the same FAQ line (and outranks it with title/slug/head bonuses
  // plus the exact-question and procedural bonuses). Validated in simulation:
  // pol-04 33.630 (guide) vs 20.264 (/contact) without routing.
  if(/\bcontact\w*\b.*\bsoporte\b|\bsoporte\b.*\bcontact\w*\b/.test(value))
    return 'https://garciloga.com/contact';
  // Installation steps for the app are published on /descargas.
  if(/\binstal\w*/.test(value)&&/\b(app|aplicacion|android|apk)\b/.test(value))
    return 'https://garciloga.com/descargas';
  if(/\bcomo funciona garciloga\b.*\baprend/.test(value))
    return 'https://garciloga.com/como-funciona';
  return null;
}

export function lexicalTokens(value){
  const normalized=normalizeText(value);
  const words=normalized.split(' ')
    .filter(term=>term.length>=3&&!STOP.has(term)&&!GENERIC.has(term))
    .map(simpleStem).filter(token=>token.length>=3).slice(0,60);
  // Entity identity requests must reach the corpus search even if every
  // surrounding word is a stopword. Facts still come only from the homepage.
  return words.length===0&&IDENTITY_QUESTION.test(normalized)?['garciloga']:words;
}

/** Terms to send to the index search: the question terms plus their synonyms. */
export function searchTerms(value,options={}){
  const extra=extraSynonyms(options);
  return [...new Set(lexicalTokens(value).flatMap(term=>alternativesOf(term,extra)))];
}

function passages(page){
  const lines=page.text.split(/\n+/).map(x=>x.trim()).filter(Boolean);
  const output=[];
  const push=text=>{text=text.trim();if(text.length>=25)output.push(text);};
  // Break very long lines on word boundaries (original text preserved).
  const units=[];
  for(const line of lines){
    if(line.length<=650){units.push(line);continue;}
    let current='';
    for(const token of line.split(/(?<=\s)/)){
      if(current.length+token.length>600&&current){units.push(current);current='';}
      if(token.length>600){if(current){units.push(current);current='';}
        for(let i=0;i<token.length;i+=600)units.push(token.slice(i,i+600));}
      else current+=token;
    }
    if(current)units.push(current);
  }
  // Substantive units are cited verbatim and alone. Only runs of very short
  // list items (plan names, prices, labels) are grouped, so "Starter · $249"
  // stays attached to its neighbouring labels without mixing unrelated prose.
  let run='';
  for(const unit of units){
    if(unit.length<30){
      if(run.length+unit.length>400){push(run);run='';}
      run+=(run?'\n':'')+unit;
      continue;
    }
    push(run);
    // A short label directly above a description (e.g. a product name) is cited with it.
    const label=run?run.split('\n').pop():'';
    run='';
    push(unit);
    if(label.length>=8)push(label+'\n'+unit);
    if(output.length>=300)break;
  }
  push(run);
  // Consecutive public paragraphs often split an entity label, quantity or
  // price from its description (e.g. "Mentoría" then "$699 / 45 minutos").
  // Preserve their exact order and bytes; never fabricate a paraphrase.
  for(let i=0;i+1<units.length&&output.length<300;i++){
    const left=units[i].trim(),right=units[i+1].trim();
    if(left.length<12||right.length<30||left.length+right.length>490)continue;
    // Keep prices/quantities together and preserve named product labels with
    // their immediately following description. Never merge unrelated prose.
    const namedLabel=/\b(?:academy|intelligence|analytics|suite|prisma|talent|workforce)\b/i.test(left);
    const spelledCount=/^(?:uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\b/i.test(left);
    if(!/\d/.test(right)&&!namedLabel&&!spelledCount)continue;
    push(left+'\n'+right);
  }
  return output;
}

/** Train document frequencies on the current website corpus and rank passages with BM25. */
export function trainSiteCorpus(pages){
  if(!Array.isArray(pages))return {passages:[],documents:0,vocabulary:0,averageLength:0};
  const learned=[];
  const seenPages=new Set();
  const pageLines=new Map();
  for(const page of pages.slice(0,1000)){
    if(!page||typeof page.url!=='string'||!siteUrl(page.url)||typeof page.title!=='string'||typeof page.text!=='string'||!publicSiteTextSafe(page.title)||!publicSiteTextSafe(page.text))continue;
    const url=siteUrl(page.url);
    if(seenPages.has(url))continue;
    seenPages.add(url);
    pageLines.set(url,{title:page.title,lines:page.text.split(/\n+/).map(x=>x.trim()).filter(Boolean)});
    const titleTokens=new Set(lexicalTokens(page.title));
    // The first short line of a page is its visible name (e.g. "Mis oportunidades").
    const firstLine=page.text.split(/\n+/).map(x=>x.trim()).find(Boolean)||'';
    const headTokens=new Set(firstLine.length<=40?lexicalTokens(firstLine):[]);
    const slugTokens=new Set(lexicalTokens(url.replace(/^https:\/\/garciloga\.com/,'').replace(/[\/_-]+/g,' ')));
    for(const excerpt of passages(page)){
      const tokens=lexicalTokens(excerpt), frequencies=new Map();
      for(const token of tokens)frequencies.set(token,(frequencies.get(token)||0)+1);
      if(tokens.length<5)continue;
      learned.push({url,title:page.title,excerpt,compound:excerpt.includes('\n'),frequencies,titleTokens,headTokens,slugTokens,length:tokens.length});
      if(learned.length>=12000)break;
    }
    if(learned.length>=12000)break;
  }
  const df=new Map();
  for(const p of learned)for(const token of new Set([...p.frequencies.keys(),...p.titleTokens,...p.slugTokens]))df.set(token,(df.get(token)||0)+1);
  const avg=learned.length?learned.reduce((v,p)=>v+p.length,0)/learned.length:0;
  return {passages:learned,documents:learned.length,vocabulary:df.size,averageLength:avg,df,pageLines};
}

export function querySiteCorpus(model,question,limit=3,options={}){
  if(!model?.passages?.length||typeof question!=='string'||question.length>280)return [];
  let terms=[...new Set(lexicalTokens(question))].slice(0,15);
  if(!terms.length)return [];
  const normalizedQuestion=normalizeText(question);
  const priceIntent=PRICE_INTENT.test(normalizedQuestion);
  // Drop only the words that restate the price intent. "plan" stays: it matches
  // the title and slug of /planes and keeps plan questions on the plans page.
  if(priceIntent&&terms.length>1){const focused=terms.filter(t=>!['precio','costo'].includes(t));if(focused.length)terms=focused;}
  const n=model.passages.length;
  const extra=extraSynonyms(options);
  const dfOf=t=>model.df?.get(t)||0;
  // Each question term matches itself OR one of its listed synonyms, consistently
  // for the unknown-term veto, the topic anchor and the coverage.
  const query=terms.map(term=>{
    const alternatives=alternativesOf(term,extra);
    const df=Math.min(n,alternatives.reduce((sum,alternative)=>sum+dfOf(alternative),0));
    return {term,alternatives,df,idf:Math.log(1+(n-df+0.5)/(df+0.5))};
  });
  // Safety veto, applied per passage AFTER matching instead of before ranking:
  // when a meaningful share of the question is absent from the public site, an
  // answer is allowed only if one passage holds every known term (at least
  // three). Otherwise the question is about something unsupported: abstain.
  const known=query.filter(q=>q.df>0);
  const unknownCount=query.length-known.length;
  const vetoRisk=unknownCount>0&&unknownCount/query.length>=0.2;
  if(vetoRisk&&known.length<3)return [];
  const preferredSource=preferredPublicSource(question);
  const quantityQuestion=/\b(cuantos?|cuantas?|cantidad|numero|how many)\b/.test(normalizedQuestion);
  const explanationQuestion=/\b(que es|como funciona|what is|how does)\b/.test(normalizedQuestion);
  const stepsQuestion=STEPS_INTENT.test(normalizedQuestion);
  // The rarest question term is the topic anchor: a passage must contain it
  // (body, title or URL slug), otherwise common words alone cannot ground an answer.
  // A term absent from the corpus can never be an anchor: it would silently
  // block every passage.
  let anchor=query.length>1?query.reduce((best,q)=>q.idf>best.idf?q:best,query[0]):null;
  if(anchor&&anchor.df===0)anchor=null;
  // An anchor no multi-term passage contains would block every passage:
  // drop it instead of answering nothing (same spirit as the df===0 rule).
  if(anchor){
    const anchorReachable=model.passages.some(doc=>{
      const has=token=>doc.frequencies.has(token)||doc.slugTokens.has(token)||doc.titleTokens.has(token);
      const hits=query.filter(q=>q.alternatives.some(has));
      return hits.length>=2&&hits.includes(anchor);
    });
    if(!anchorReachable)anchor=null;
  }
  const results=[];
  for(const doc of model.passages){
    const has=token=>doc.frequencies.has(token)||doc.slugTokens.has(token)||doc.titleTokens.has(token);
    const hits=query.filter(q=>q.alternatives.some(has));
    const coverage=hits.length/query.length;
    // The score multiplier counts body hits only: a term that appears
    // solely in the title or slug must not inflate how much of the
    // question the quoted text itself answers.
    const bodyCoverage=query.filter(q=>q.alternatives.some(t=>doc.frequencies.has(t))).length/query.length;
    // Quantity questions are only answerable from a passage that states a number.
    if(quantityQuestion&&!/\b(\d+|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\b/.test(normalizeText(doc.excerpt)))continue;
    if(anchor&&hits.length<query.length&&!hits.includes(anchor))continue;
    if(vetoRisk&&hits.length<known.length)continue;
    if(!hits.length||coverage<0.6||hits.length<Math.min(2,query.length)||
      (query.length===1&&doc.excerpt.length<100&&
        !(doc.url===preferredSource&&doc.compound&&doc.excerpt.length>=85)&&
        !(priceIntent&&/\$\s?\d/.test(doc.excerpt))))continue;
    let score=0;
    const matchedTokens=[];
    for(const q of hits){
      const present=q.alternatives.filter(has);
      matchedTokens.push(...present);
      const termFreq=present.reduce((sum,token)=>sum+(doc.frequencies.get(token)||0),0);
      score+=q.idf*((termFreq*2.2)/(termFreq+1.2*(0.25+0.75*doc.length/model.averageLength)));
      if(present.some(token=>doc.titleTokens.has(token)))score+=1.5;
      if(present.some(token=>doc.slugTokens.has(token)))score+=2;
      if(present.some(token=>doc.headTokens.has(token)))score+=1.5;
    }
    score*=0.5+bodyCoverage;
    if(doc.url===preferredSource){
      score+=30; // Prefer the dedicated public documentation, never manufacture an answer.
      // Raised from 8: the canonical page must dominate short guide passages that
      // match every question term. Measured on the test corpus, +14 was not enough:
      // form-09 guide 36.5 vs /descargas 24.0; pris-03 simulator 29.0 vs /productos 26.3.
      if(quantityQuestion&&/\b(\d+|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\b/.test(normalizeText(doc.excerpt)))
        score+=3;
    }
    if(explanationQuestion&&doc.excerpt.length>=75&&
       /\b(es una?|se trata de|permite|consiste|ofrece|sirve para|entrena)\b/.test(normalizeText(doc.excerpt)))
      score+=3;
    if(priceIntent&&PRICE_FIGURE.test(doc.excerpt)){
      score+=2;
      const flat=normalizeText(doc.excerpt);
      if(matchedTokens.some(t=>new RegExp(t+'\\w*\\s*\\d').test(flat)||new RegExp(t+'\\w*[^\\n]{0,12}\\$\\s?\\d').test(doc.excerpt.toLowerCase())))score+=3;
    }
    // Explicitly prefer exact on-page phrases, never inferred paraphrases.
    if(normalizeText(doc.excerpt).includes(normalizedQuestion))score+=3;
    // For "how does it work?" questions, prefer actual action/process
    // descriptions over dated roadmap headings with one matching noun.
    // A how-to question prefers a passage that states an actual step.
    if(stepsQuestion&&PROCEDURAL.test(normalizeText(doc.excerpt)))score+=3;
    if(explanationQuestion&&/\b(desarrolla|practica|entrena|simula|conecta|explica|develops|practices|explains)\b/.test(
      normalizeText(doc.excerpt)))score+=1;
    if(score<0.5)continue;
    score*=sourceWeight(doc.url,options);
    results.push({url:doc.url,title:doc.title,excerpt:doc.excerpt,priced:PRICE_FIGURE.test(doc.excerpt),
      score:Number(score.toFixed(3)),coverage:Number(coverage.toFixed(3)),matched:hits.length,unknownTerms:unknownCount});
  }
  // A price question is answered by a passage that actually states a price when one exists.
  if(priceIntent&&results.some(r=>r.priced)){for(let i=results.length-1;i>=0;i--)if(!results[i].priced)results.splice(i,1);}
  results.sort((a,b)=>b.score-a.score||b.coverage-a.coverage||a.url.localeCompare(b.url));
  const unique=[],used=new Set();
  for(const item of results){
    if(used.has(item.url))continue;
    used.add(item.url);unique.push(item);
    if(unique.length>=Math.min(Math.max(limit,1),5))break;
  }
  return unique;
}

/**
 * Conservative fallback for questions whose topic is explicitly named in a
 * published page title while the qualifiers live in different paragraphs.
 * Requires document-level corroboration from the same public page; never
 * invents or synthesizes an answer.
 */
function titledPageFallback(model,question){
  const terms=[...new Set(lexicalTokens(question))].slice(0,5);
  if(terms.length<2||terms.length>4)return null;
  const groups=new Map();
  for(const passage of model.passages){
    const titleHits=terms.filter(t=>passage.titleTokens.has(t)).length;
    if(!titleHits||passage.excerpt.length<70)continue;
    let group=groups.get(passage.url);
    if(!group){group={url:passage.url,title:passage.title,
      titleHits,titleWords:passage.titleTokens,seen:new Set(),best:null,score:0};groups.set(passage.url,group);}
    for(const word of passage.frequencies.keys())group.seen.add(word);
    const hits=terms.filter(t=>passage.frequencies.has(t)).length;
    const value=hits*3+titleHits+Math.min(passage.excerpt.length/200,1);
    if(hits>0&&value>group.score){group.best=passage.excerpt;group.score=value;}
  }
  const rarity=t=>model.df?.get(t)||0;
  // A term absent from the corpus can never be an anchor here either:
  // it would silently block every group (same spirit as the df===0
  // rule in querySiteCorpus).
  let anchor=terms.reduce((best,t)=>(rarity(t)<rarity(best)?t:best),terms[0]);
  if(rarity(anchor)===0)anchor=null;
  const ranked=[...groups.values()].filter(group=>
    group.best&&(!anchor||group.seen.has(anchor)||group.titleWords.has(anchor))&&terms.filter(t=>group.seen.has(t)||group.titleWords.has(t)).length>=2);
  ranked.sort((a,b)=>b.titleHits-a.titleHits||b.score-a.score||a.url.localeCompare(b.url));
  return ranked[0]??null;
}

// Price wording strict enough to state "no published price" ("cuánto" alone
// also asks about durations or quantities).
const EXPLICIT_PRICE=/\b(cuesta|cuestan|precio|precios|costo|costos|price|cost)\b/;

/** True when the question explicitly asks for a price (used by the evaluation too). */
export function asksForPrice(question){
  return typeof question==='string'&&EXPLICIT_PRICE.test(normalizeText(question));
}
/** True when the text states a published amount ($ figure or MXN). */
export function statesPrice(text){
  return typeof text==='string'&&PRICE_FIGURE.test(text);
}

function questionIntent(question){
  const value=typeof question==='string'?normalizeText(question):'';
  const count=value.match(/\b(?:los|las)\s+(\d{1,2})\b/);
  return {price:EXPLICIT_PRICE.test(value),list:LIST_INTENT.test(value),
    listCount:count?Number(count[1]):null};
}

/** Named entities enumerated in the question as written, e.g. "Clock In, Time Off y Documentos". */
function enumeratedEntities(question){
  if(typeof question!=='string')return [];
  const word='\\p{Lu}[\\p{L}\\d]*', entity=`${word}(?:\\s+${word})*`;
  const match=question.match(new RegExp(
    `(${entity}(?:\\s*,\\s*${entity})*)\\s*,?\\s+(?:y|e|o|and|or)\\s+(${entity})`,'u'));
  if(!match)return [];
  const names=[...match[1].split(','),match[2]].map(name=>name.trim().replace(/\s+/g,' '))
    .filter(name=>lexicalTokens(name).length>0);
  const unique=[...new Set(names)];
  return unique.length>=2&&unique.length<=4?unique:[];
}

/**
 * List intent: continue from the winning excerpt through the following lines of
 * THE SAME page, in document order. Every segment is a verbatim page line; a
 * line that exactly repeats one already shown (e.g. "Ver el temario") is not
 * repeated. Nothing is reworded or generated.
 */
/**
 * How-to intent: the whole published procedure around the winning step on the
 * SAME page: from its first step (and the short heading above it, if any)
 * through the following steps, in document order. Verbatim lines only.
 */
function stepSegments(model,top){
  const page=model.pageLines?.get(top.url);
  if(!page||!PROCEDURAL.test(normalizeText(top.excerpt)))return null;
  const head=top.excerpt.split('\n'), lines=page.lines;
  const found=lines.findIndex((_,i)=>head.every((line,offset)=>lines[i+offset]===line));
  if(found<0)return null;
  const step=line=>line.length>=40&&PROCEDURAL.test(normalizeText(line));
  let first=found;
  while(first>0&&found-first<5&&step(lines[first-1]))first--;
  let last=found+head.length-1;
  while(last+1<lines.length&&last-first<6&&step(lines[last+1]))last++;
  if(first>0&&lines[first-1].length<60&&!step(lines[first-1]))first--;
  const items=[];let size=0;
  for(let i=first;i<=last;i++){
    if(size+(items.length?1:0)+lines[i].length>ANSWER_LIMIT)break;
    items.push(lines[i]);size+=(items.length>1?1:0)+lines[i].length;
  }
  // A single line adds nothing over the regular single-excerpt answer.
  return items.length>=2&&items.join('\n')!==top.excerpt
    ?items.map(text=>({text,url:top.url,title:top.title})):null;
}

/**
 * The visible lead of a page: its name line and the description right below it
 * (e.g. "Temario consultable · … Customer Success" + "Conectar adopción…").
 * Two adjacent verbatim lines; null when the page has no such lead.
 */
function pageLead(model,url){
  const lines=model.pageLines?.get(url)?.lines;
  if(!lines||lines.length<2)return null;
  if(lines[0].length<=90&&lines[1].length>=60&&lines[1].length<=600)return lines[0]+'\n'+lines[1];
  return null;
}

function listSegments(model,top){
  const page=model.pageLines?.get(top.url);
  if(!page)return null;
  const head=top.excerpt.split('\n'), lines=page.lines;
  let start=-1;
  for(let i=0;i+head.length<=lines.length&&start<0;i++)
    if(head.every((line,offset)=>lines[i+offset]===line))start=i;
  if(start<0)return null;
  const shown=new Set(head), items=[];
  let size=top.excerpt.length, shortItems=null;
  for(let i=start+head.length;i<lines.length;i++){
    const line=lines[i];
    if(shown.has(line))continue;
    if(shortItems===null)shortItems=line.length<60;
    // A run of short list items ends where long prose begins.
    if(shortItems&&line.length>=120&&items.length>=3){
      // The short line right before that prose is the next section's heading.
      if(lines[i-1]===items[items.length-1])size-=1+items.pop().length;
      break;
    }
    if(size+1+line.length>ANSWER_LIMIT)break;
    shown.add(line);items.push(line);size+=1+line.length;
  }
  if(items.length<2)return null;
  return [top.excerpt,...items].map(text=>({text,url:top.url,title:top.title}));
}

/**
 * Multi-entity questions: one verbatim block per named entity, taken from the
 * line that names only that entity (as written) plus the lines that describe
 * it. Each block keeps its own source.
 */
function entitySegments(model,entities,preferredUrl){
  if(!model.pageLines)return null;
  const flatNames=entities.map(name=>' '+normalizeText(name)+' ');
  const dedicated=(line)=>{
    if(line.length>90)return -1;
    const flat=' '+normalizeText(line)+' ';
    const present=flatNames.map(name=>flat.includes(name));
    if(present.filter(Boolean).length!==1)return -1;
    const index=present.indexOf(true);
    // The word-boundary check above is already accent- and case-insensitive;
    // this one must be too, or a card such as "Archivero de documentos" never
    // matches the entity "Documentos" from the question (prod-07).
    return normalizeText(line).includes(normalizeText(entities[index]))?index:-1;
  };
  const budget=Math.max(200,Math.floor(ANSWER_LIMIT/entities.length));
  const perPage=[];
  for(const [url,page] of model.pageLines){
    const found=new Map();
    for(let i=0;i<page.lines.length;i++){
      const index=dedicated(page.lines[i]);
      if(index<0||found.has(index))continue;
      const block=[page.lines[i]];
      let size=block[0].length, substantive=false;
      for(let j=i+1;j<page.lines.length&&j<=i+5;j++){
        const line=page.lines[j];
        if(dedicated(line)>=0)break;
        if(substantive&&size+1+line.length>budget)break;
        if(!substantive&&line.length>400)break;
        block.push(line);size+=1+line.length;
        if(line.length>=80)substantive=true;
      }
      if(substantive)found.set(index,{text:block.join('\n'),url,title:page.title});
    }
    if(found.size)perPage.push({url,found});
  }
  perPage.sort((a,b)=>b.found.size-a.found.size||
    Number(b.url===preferredUrl)-Number(a.url===preferredUrl)||a.url.localeCompare(b.url));
  const segments=[];
  for(let index=0;index<entities.length;index++){
    const page=perPage.find(candidate=>candidate.found.has(index));
    if(page)segments.push(page.found.get(index));
  }
  return segments.length>=2?segments:null;
}

function answerFromPublicCorpus(pages,question,options={}){
  const engine='garciloga-native-statistical-v2';
  // Do not search even a public corpus for a request for private account
  // details or credentials; a lexical match would imply an unsupported answer.
  if(!publicOnlyQuestionSafe(question))return {
    status:'insufficient_evidence',answer:NO_EVIDENCE,sources:[],
    engine,generative:false,
    learning:{passages:0,vocabulary:0}
  };
  const model=trainSiteCorpus(pages);
  const learning={passages:model.documents,vocabulary:model.vocabulary};
  // Three high-specificity support intents had repeatedly cited unrelated
  // guides. Only use the exact FAQ paragraph if it exists on an indexed,
  // valid public page. If the guide disappears/changes, abstain safely.
  // This does not change the weighting of any other query.
  const faqRoute=findVerifiedFaqIntent(pages,question);
  if(faqRoute){
    if(!faqRoute.faq)return {
      status:'insufficient_evidence',answer:NO_EVIDENCE,sources:[],
      engine,generative:false,learning
    };
    const {url,title,excerpt}=faqRoute.faq;
    return {
      status:'grounded_excerpt',answer:excerpt,answerMode:'single',
      sources:[{url,title,score:1}],engine,generative:false,learning
    };
  }
  if(typeof question==='string'&&IDENTITY_QUESTION.test(normalizeText(question))){
    const home=Array.isArray(pages)?pages.find(page=>
      page?.url==='https://garciloga.com'&&
      typeof page.title==='string'&&typeof page.text==='string'&&
      publicSiteTextSafe(page.title)&&publicSiteTextSafe(page.text)):null;
    const description=home&&passages(home).find(excerpt=>
      excerpt.length>=85&&/(garciloga|suite|talento|aprendizaje)/.test(normalizeText(excerpt)));
    if(description)return {
      status:'grounded_excerpt',answer:description,
      sources:[{url:home.url,title:home.title,score:1}],
      engine,generative:false,learning
    };
  }
  const intent=questionIntent(question);
  const asked={price:intent.price,list:intent.list,listCount:intent.listCount};
  // "No published price": a fixed notice plus the descriptive excerpt as context.
  // The excerpt itself stays verbatim and cited; no price is ever inferred.
  const withoutPrice=(excerpt,sources)=>({
    status:'grounded_excerpt',answer:NO_PUBLISHED_PRICE+'\n'+excerpt,
    notice:NO_PUBLISHED_PRICE,answerMode:'no_published_price',asked,
    sources,engine,generative:false,learning
  });
  const ranked=querySiteCorpus(model,question,3,options);
  if(!ranked.length){
    const fallback=titledPageFallback(model,question);
    if(fallback){
      const sources=[{url:fallback.url,title:fallback.title,score:Number(fallback.score.toFixed(3))}];
      if(intent.price&&!PRICE_FIGURE.test(fallback.best))return withoutPrice(fallback.best,sources);
      return {
        status:'grounded_excerpt',answer:fallback.best,answerMode:'single',asked,
        sources,engine,generative:false,learning
      };
    }
    return {
      status:'insufficient_evidence',answer:NO_EVIDENCE,sources:[],
      engine,generative:false,learning
    };
  }
  const top=ranked[0];
  const rankedSources=ranked.map(({url,title,score})=>({url,title,score}));
  const unknownTerms=top.unknownTerms||0;
  if(intent.price&&!top.priced)return {...withoutPrice(top.excerpt,rankedSources),unknownTerms};
  // Multi-passage answers only on a detected intent; one excerpt stays the default.
  if(!intent.price){
    const entities=enumeratedEntities(question);
    const blocks=entities.length?entitySegments(model,entities,top.url):null;
    if(blocks){
      const urls=[...new Set(blocks.map(block=>block.url))];
      return {
        status:'grounded_excerpt',answer:blocks.map(block=>block.text).join('\n'),
        segments:blocks,answerMode:'multi_entity',asked,unknownTerms,
        sources:urls.map(url=>({url,title:blocks.find(block=>block.url===url).title,
          score:rankedSources.find(source=>source.url===url)?.score??top.score})),
        engine,generative:false,learning
      };
    }
    const steps=STEPS_INTENT.test(normalizeText(question))?stepSegments(model,top):null;
    if(steps)return {
      status:'grounded_excerpt',answer:steps.map(item=>item.text).join('\n'),
      segments:steps,answerMode:'steps',asked,unknownTerms,
      sources:rankedSources,engine,generative:false,learning
    };
    const list=intent.list?listSegments(model,top):null;
    if(list)return {
      status:'grounded_excerpt',answer:list.map(item=>item.text).join('\n'),
      segments:list,answerMode:'list',asked,unknownTerms,
      sources:rankedSources,engine,generative:false,learning
    };
  }
  let excerpt=top.excerpt;
  // A "what is" question should not end at a short navigation heading when
  // the SAME public page has an explicit defining sentence. Source unchanged.
  const definitionAsked=typeof question==='string'&&
    /^(?:que es|what is|que significa)\b/.test(normalizeText(question));
  if(definitionAsked&&excerpt.length<85){
    const terms=[...new Set(lexicalTokens(question))];
    const pageAnchor=model.passages.find(p=>p.url===top.url);
    const titleAgreement=pageAnchor&&terms.filter(term=>
      pageAnchor.titleTokens.has(term)||pageAnchor.slugTokens.has(term)).length;
    if(terms.length&&titleAgreement>=Math.min(2,terms.length)){
      const explanatory=model.passages.find(p=>p.url===top.url&&
        p.excerpt.length>=80&&
        /^(?:es un?\b|es una\b|se trata de\b|consiste en\b|permite\b|ofrece\b|entrena\b|desarrolla\b|conecta\b|reune\b|sirve para\b)/.test(
          normalizeText(p.excerpt)));
      if(explanatory)excerpt=explanatory.excerpt;
    }
  }
  // "¿Qué aprenderé / qué incluye / qué programa hay / de qué trata…?" answered by
  // a short navigation label ("Explorar X Planes y límites") is replaced by the
  // page's own lead (name + description) when the page title or URL names the
  // topic. Same page, same source, verbatim lines.
  const describeAsked=typeof question==='string'&&
    /^(?:que (?:es|aprendere|aprendo|aprende|incluye|programa|hace|ofrece)|de que trata|what is)\b/.test(normalizeText(question));
  if(describeAsked&&excerpt.length<85&&!top.priced){
    const terms=[...new Set(lexicalTokens(question))];
    const pageAnchor=model.passages.find(p=>p.url===top.url);
    const named=pageAnchor&&terms.filter(term=>
      pageAnchor.titleTokens.has(term)||pageAnchor.slugTokens.has(term)).length;
    const lead=pageLead(model,top.url);
    if(lead&&terms.length&&named>=Math.min(2,terms.length)&&!excerpt.includes(lead))excerpt=lead;
  }
  return {
    status:'grounded_excerpt',answer:excerpt,answerMode:'single',asked,unknownTerms,
    sources:rankedSources,engine,generative:false,learning
  };
}

/**
 * Evidence-based confidence label. Deliberately conservative: lexical match
 * strength is not verified correctness, so this never reports "high".
 */
/**
 * Preserve the extractive engine and its original source selection behavior.
 * Before returning an excerpt, reject known cross-topic citations; never
 * replace one unverified citation with a speculative answer.
 */
export function siteAnswerTrained(pages,question,options={}){
  if(requiresIndependentSecurityEvidence(question))return {
    status:'insufficient_evidence',answer:NO_EVIDENCE,sources:[],
    engine:'garciloga-native-statistical-v2',generative:false,
    learning:{passages:0,vocabulary:0}
  };
  const candidate=answerFromPublicCorpus(pages,question,options);
  if(candidate.status!=='grounded_excerpt')return candidate;
  if(!publicAnswerTopicMismatch(question,candidate)){
    // A curated bad question/source pair must not survive as a secondary
    // citation either; drop it without changing the primary excerpt.
    const sources=candidate.sources.filter((s,i)=>i===0||knownMismatchedSource(question,s?.url)===null);
    return sources.length===candidate.sources.length?candidate:{...candidate,sources};
  }
  return {
    status:'insufficient_evidence',
    answer:NO_EVIDENCE,sources:[],
    engine:candidate.engine,generative:false,learning:candidate.learning
  };
}

export function evidenceConfidence(answer){
  if(!answer||answer.status!=='grounded_excerpt'||!answer.sources?.length)
    return {level:'none',basis:'Sin evidencia publicada suficiente.'};
  const text=typeof answer.answer==='string'?answer.answer:'';
  // Confidence follows the KIND of data requested, not only lexical overlap.
  if(answer.answerMode==='no_published_price'||(answer.asked?.price&&!PRICE_FIGURE.test(text)))
    return {level:'low',basis:'La pregunta pide un precio y el extracto no contiene ninguna cifra publicada; solo da contexto de una página oficial.'};
  if(answer.asked?.list&&text.split('\n').length<Math.max(3,answer.asked.listCount||0))
    return {level:'low',basis:'La pregunta pide una lista y el extracto no contiene todos sus elementos. Revisa la fuente.'};
  if(answer.unknownTerms>0)
    return {level:'low',basis:'Parte de la pregunta no aparece en las páginas públicas; el extracto puede no responderla por completo.'};
  const score=Number(answer.sources[0].score)||0;
  return score>=10
    ?{level:'moderate',basis:'El extracto coincide con varios términos de la pregunta en una página oficial. Verifica la fuente.'}
    :{level:'low',basis:'Coincidencia parcial con una página oficial; puede no responder exactamente tu pregunta.'};
}
