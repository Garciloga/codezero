/**
 * Nara Site Brain v2: statistical retrieval learned exclusively from currently
 * indexed Garciloga public pages. No pretrained language model or external API.
 * Extractive only: every answer is a verbatim paragraph from a source page.
 */
import {normalizeText,siteUrl} from './site-brain.mjs';
import {publicSiteTextSafe} from './site-evidence-safety.mjs';
import {publicOnlyQuestionSafe} from './site-question-scope.mjs';

const NO_EVIDENCE = 'No encontré evidencia suficiente en las páginas públicas verificadas de Garciloga para responder esta pregunta con seguridad.';
const STOP = new Set(('a al algo and are as at be by como con cual cuales cuando de del donde el ella en es esta estas este estos how in is it la las lo los mas me mi mis no of on or para pero por que se si sin son su sus the to un una unos unas was what when where which who why with y yo cuanto cuantos cuanta cuantas cuesta cuestan cuesto cuestas existe existen hay tiene tienen tengo ofrece ofrecen incluye incluyen hace hacen puedo puede pueden quien quienes cual aprendere aprenderemos significa ser fue sobre entre trata tratan').split(' '));
const GENERIC = new Set(['garciloga','nara','pagina','plataforma','sistema','modulo','funcion','funciona','funcionar','ayuda','quiero','necesito']);
const IDENTITY_QUESTION=/^(?:(?:que|quien) es|que hace|what is|what does|hablame de|tell me about) garciloga(?: para empresas| y para quien es)?$|^para que sirve garciloga$/;


function simpleStem(term){
  if(term.length>5&&term.endsWith('es'))term=term.slice(0,-2);
  else if(term.length>4&&term.endsWith('s'))term=term.slice(0,-1);
  if(term.length>6&&/(ando|iendo|aron|ieron|amos)$/.test(term))term=term.replace(/(ando|iendo|aron|ieron|amos)$/,'');
  // Light truncation stemmer: relates cancelo/cancelacion/cancelar, suscripcion/suscripciones.
  return term.length>6?term.slice(0,6):term;
}
export const PRICE_INTENT=/\b(cuanto|cuesta|cuestan|precio|precios|costo|costos|price|cost|vale)\b/;

/**
 * Public-source routing is metadata only: no preset answers or outside facts.
 * Every selected excerpt must still exist word-for-word in indexed evidence.
 */
export function preferredPublicSource(question){
  const value=normalizeText(question);
  if(/\b(cuantos?|cuantas?|cantidad|numero|how many)\b.*\bproductos?\b/.test(value)||
     /\b(garciloga academy|skills intelligence|growth suite|orbit analytics)\b/.test(value)||
     /\bque es garciloga prisma\b/.test(value))
    return 'https://garciloga.com/productos';
  if(/\bgarciloga talent\b.*\bbolsa\b|\bbolsa\b.*\bgarciloga talent\b/.test(value))
    return 'https://garciloga.com/garciloga-talent';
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
    const namedLabel=/\b(?:academy|intelligence|analytics|suite|prisma|talent)\b/i.test(left);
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
  for(const page of pages.slice(0,1000)){
    if(!page||typeof page.url!=='string'||!siteUrl(page.url)||typeof page.title!=='string'||typeof page.text!=='string'||!publicSiteTextSafe(page.title)||!publicSiteTextSafe(page.text))continue;
    const url=siteUrl(page.url);
    if(seenPages.has(url))continue;
    seenPages.add(url);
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
  return {passages:learned,documents:learned.length,vocabulary:df.size,averageLength:avg,df};
}

export function querySiteCorpus(model,question,limit=3){
  if(!model?.passages?.length||typeof question!=='string'||question.length>280)return [];
  let query=[...new Set(lexicalTokens(question))].slice(0,15);
  if(!query.length)return [];
  const priceAsked=PRICE_INTENT.test(normalizeText(question));
  if(priceAsked&&query.length>1){const focused=query.filter(t=>!['plan','precio','costo'].includes(t));if(focused.length)query=focused;}
  const n=model.passages.length;
  // Safety veto: a content term never seen anywhere on the public site means the
  // question asks about something unsupported; abstain rather than match the rest.
  const unknown=query.filter(t=>!(model.df?.get(t)>0));
  if(unknown.length&&unknown.length/query.length>=0.2)return [];
  const priceIntent=priceAsked;
  const preferredSource=preferredPublicSource(question);
  const normalizedQuestion=normalizeText(question);
  const quantityQuestion=/\b(cuantos?|cuantas?|cantidad|numero|how many)\b/.test(normalizedQuestion);
  const explanationQuestion=/\b(que es|como funciona|what is|how does)\b/.test(normalizedQuestion);
  // The rarest question term is the topic anchor: a passage must contain it
  // (body, title or URL slug), otherwise common words alone cannot ground an answer.
  const idfOf=t=>Math.log(1+(n-(model.df?.get(t)||0)+0.5)/((model.df?.get(t)||0)+0.5));
  const anchor=query.length>1?query.reduce((best,t)=>idfOf(t)>idfOf(best)?t:best,query[0]):null;
  const results=[];
  for(const doc of model.passages){
    const hits=query.filter(token=>doc.frequencies.has(token)||doc.slugTokens.has(token)||doc.titleTokens.has(token));
    const coverage=hits.length/query.length;
    // Quantity questions are only answerable from a passage that states a number.
    if(quantityQuestion&&!/\b(\d+|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\b/.test(normalizeText(doc.excerpt)))continue;
    if(anchor&&hits.length<query.length&&!hits.includes(anchor))continue;
    if(!hits.length||coverage<0.6||hits.length<Math.min(2,query.length)||
      (query.length===1&&doc.excerpt.length<100&&
        !(doc.url===preferredSource&&doc.compound&&doc.excerpt.length>=85)&&
        !(priceIntent&&/\$\s?\d/.test(doc.excerpt))))continue;
    let score=0;
    for(const term of hits){
      const termFreq=doc.frequencies.get(term)||0;
      const freq=model.df?.get(term)||0;
      const idf=Math.log(1+(n-freq+0.5)/(freq+0.5));
      score+=idf*((termFreq*2.2)/(termFreq+1.2*(0.25+0.75*doc.length/model.averageLength)));
      if(doc.titleTokens.has(term))score+=1.5;
      if(doc.slugTokens.has(term))score+=2;
      if(doc.headTokens.has(term))score+=1.5;
    }
    score*=0.5+coverage;
    if(doc.url===preferredSource){
      score+=8; // Prefer the dedicated public documentation, never manufacture an answer.
      if(quantityQuestion&&/\b(\d+|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\b/.test(normalizeText(doc.excerpt)))
        score+=3;
    }
    if(explanationQuestion&&doc.excerpt.length>=75&&
       /\b(es una?|se trata de|permite|consiste|ofrece|sirve para)\b/.test(normalizeText(doc.excerpt)))
      score+=3;
    if(priceIntent&&/\$\s?\d|\d+\s?MXN/i.test(doc.excerpt)){
      score+=2;
      const flat=normalizeText(doc.excerpt);
      if(hits.some(t=>new RegExp(t+'\\w*\\s*\\d').test(flat)||new RegExp(t+'\\w*[^\\n]{0,12}\\$\\s?\\d').test(doc.excerpt.toLowerCase())))score+=3;
    }
    // Explicitly prefer exact on-page phrases, never inferred paraphrases.
    if(normalizeText(doc.excerpt).includes(normalizeText(question)))score+=3;
    // For "how does it work?" questions, prefer actual action/process
    // descriptions over dated roadmap headings with one matching noun.
    if(explanationQuestion&&/\b(desarrolla|practica|entrena|simula|conecta|explica|develops|practices|explains)\b/.test(
      normalizeText(doc.excerpt)))score+=1;
    if(score<0.5)continue;
    results.push({url:doc.url,title:doc.title,excerpt:doc.excerpt,priced:/\$\s?\d|\d+\s?MXN/i.test(doc.excerpt),
      score:Number(score.toFixed(3)),coverage:Number(coverage.toFixed(3)),matched:hits.length});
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
  const anchor=terms.reduce((best,t)=>(rarity(t)<rarity(best)?t:best),terms[0]);
  const ranked=[...groups.values()].filter(group=>
    group.best&&(group.seen.has(anchor)||group.titleWords.has(anchor))&&terms.filter(t=>group.seen.has(t)||group.titleWords.has(t)).length>=2);
  ranked.sort((a,b)=>b.titleHits-a.titleHits||b.score-a.score||a.url.localeCompare(b.url));
  return ranked[0]??null;
}

export function siteAnswerTrained(pages,question){
  // Do not search even a public corpus for a request for private account
  // details or credentials; a lexical match would imply an unsupported answer.
  if(!publicOnlyQuestionSafe(question))return {
    status:'insufficient_evidence',answer:NO_EVIDENCE,sources:[],
    engine:'garciloga-native-statistical-v2',generative:false,
    learning:{passages:0,vocabulary:0}
  };
  const model=trainSiteCorpus(pages);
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
      engine:'garciloga-native-statistical-v2',generative:false,
      learning:{passages:model.documents,vocabulary:model.vocabulary}
    };
  }
  const ranked=querySiteCorpus(model,question);
  if(!ranked.length){
    const fallback=titledPageFallback(model,question);
    if(fallback)return {
      status:'grounded_excerpt',answer:fallback.best,
      sources:[{url:fallback.url,title:fallback.title,score:Number(fallback.score.toFixed(3))}],
      engine:'garciloga-native-statistical-v2',generative:false,
      learning:{passages:model.documents,vocabulary:model.vocabulary}
    };
    return {
      status:'insufficient_evidence',answer:NO_EVIDENCE,sources:[],
      engine:'garciloga-native-statistical-v2',generative:false,
      learning:{passages:model.documents,vocabulary:model.vocabulary}
    };
  }
  const top=ranked[0];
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
        /^(?:es un?\b|es una\b|se trata de\b|consiste en\b|permite\b|ofrece\b)/.test(
          normalizeText(p.excerpt)));
      if(explanatory)excerpt=explanatory.excerpt;
    }
  }
  return {
    status:'grounded_excerpt',answer:excerpt,
    sources:ranked.map(({url,title,score})=>({url,title,score})),
    engine:'garciloga-native-statistical-v2',generative:false,
    learning:{passages:model.documents,vocabulary:model.vocabulary}
  };
}

/**
 * Evidence-based confidence label. Deliberately conservative: lexical match
 * strength is not verified correctness, so this never reports "high".
 */
export function evidenceConfidence(answer){
  if(!answer||answer.status!=='grounded_excerpt'||!answer.sources?.length)
    return {level:'none',basis:'Sin evidencia publicada suficiente.'};
  const score=Number(answer.sources[0].score)||0;
  return score>=10
    ?{level:'moderate',basis:'El extracto coincide con varios términos de la pregunta en una página oficial. Verifica la fuente.'}
    :{level:'low',basis:'Coincidencia parcial con una página oficial; puede no responder exactamente tu pregunta.'};
}
