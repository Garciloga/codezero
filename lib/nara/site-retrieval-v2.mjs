/**
 * Nara Site Brain v2: statistical retrieval learned exclusively from currently
 * indexed Garciloga public pages. No pretrained language model or external API.
 * Extractive only: every answer is a verbatim paragraph from a source page.
 */
import {normalizeText,siteUrl} from './site-brain.mjs';
import {publicSiteTextSafe} from './site-evidence-safety.mjs';

const NO_EVIDENCE = 'No encontré evidencia suficiente en las páginas públicas verificadas de Garciloga para responder esta pregunta con seguridad.';
const STOP = new Set(('a al algo and are as at be by como con cual cuales cuando de del donde el ella en es esta estas este estos how in is it la las lo los mas me mi mis no of on or para pero por que se si sin son su sus the to un una unos unas was what when where which who why with y yo').split(' '));
const GENERIC = new Set(['garciloga','nara','pagina','plataforma','sistema','modulo','funcion','funciona','funcionar','ayuda','quiero','necesito']);
const IDENTITY_QUESTION=/^(?:(?:que|quien) es|que hace|what is|what does|hablame de|tell me about) garciloga(?: para empresas)?$/;


function simpleStem(term){
  if(term.length>6&&term.endsWith('es'))term=term.slice(0,-2);
  else if(term.length>5&&term.endsWith('s'))term=term.slice(0,-1);
  if(term.length>6&&/(ando|iendo|aron|ieron|amos)$/.test(term))return term.replace(/(ando|iendo|aron|ieron|amos)$/,'');
  if(term.length>6&&/(ar|er|ir|an|en)$/.test(term))return term.slice(0,-2);
  return term;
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
  const output=[];
  // Long passages are broken on word boundaries, preserving the actual original text.
  for(const paragraph of page.text.split(/\n+/).map(s=>s.trim()).filter(Boolean)){
    if(paragraph.length<25)continue;
    if(paragraph.length<=700){output.push(paragraph);continue;}
    let current='';
    for(const token of paragraph.split(/(?<=\s)/)){
      if(current.length+token.length>650&&current.length>0){output.push(current.trim());current='';}
      if(token.length>650){
        if(current){output.push(current.trim());current='';}
        for(let i=0;i<token.length;i+=650)output.push(token.slice(i,i+650));
      }else current+=token;
    }
    if(current.trim().length>=25)output.push(current.trim());
  }
  return output.slice(0,150);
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
    for(const excerpt of passages(page)){
      const tokens=lexicalTokens(excerpt), frequencies=new Map();
      for(const token of tokens)frequencies.set(token,(frequencies.get(token)||0)+1);
      if(tokens.length<5)continue;
      learned.push({url,title:page.title,excerpt,frequencies,titleTokens,length:tokens.length});
      if(learned.length>=10000)break;
    }
    if(learned.length>=10000)break;
  }
  const df=new Map();
  for(const p of learned)for(const token of p.frequencies.keys())df.set(token,(df.get(token)||0)+1);
  const avg=learned.length?learned.reduce((v,p)=>v+p.length,0)/learned.length:0;
  return {passages:learned,documents:learned.length,vocabulary:df.size,averageLength:avg,df};
}

export function querySiteCorpus(model,question,limit=3){
  if(!model?.passages?.length||typeof question!=='string'||question.length>280)return [];
  const query=[...new Set(lexicalTokens(question))].slice(0,15);
  if(!query.length)return [];
  const n=model.passages.length;
  const results=[];
  for(const doc of model.passages){
    const hits=query.filter(token=>doc.frequencies.has(token));
    const coverage=hits.length/query.length;
    if(!hits.length||coverage<0.67||hits.length<Math.min(2,query.length)||
      (query.length===1&&doc.excerpt.length<70))continue;
    let score=0;
    for(const term of hits){
      const termFreq=doc.frequencies.get(term)||0;
      const freq=model.df?.get(term)||0;
      const idf=Math.log(1+(n-freq+0.5)/(freq+0.5));
      score+=idf*((termFreq*2.2)/(termFreq+1.2*(0.25+0.75*doc.length/model.averageLength)));
      if(doc.titleTokens.has(term))score+=1.5;
    }
    score*=0.5+coverage;
    // Explicitly prefer exact on-page phrases, never inferred paraphrases.
    if(normalizeText(doc.excerpt).includes(normalizeText(question)))score+=3;
    if(score<0.5)continue;
    results.push({url:doc.url,title:doc.title,excerpt:doc.excerpt,
      score:Number(score.toFixed(3)),coverage:Number(coverage.toFixed(3)),matched:hits.length});
  }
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
      titleHits,seen:new Set(),best:null,score:0};groups.set(passage.url,group);}
    for(const word of passage.frequencies.keys())group.seen.add(word);
    const hits=terms.filter(t=>passage.frequencies.has(t)).length;
    const value=hits*3+titleHits+Math.min(passage.excerpt.length/200,1);
    if(hits>0&&value>group.score){group.best=passage.excerpt;group.score=value;}
  }
  const ranked=[...groups.values()].filter(group=>
    group.best&&terms.filter(t=>group.seen.has(t)||group.titleHits&&
      model.passages.some(p=>p.url===group.url&&p.titleTokens.has(t))).length>=2);
  ranked.sort((a,b)=>b.titleHits-a.titleHits||b.score-a.score||a.url.localeCompare(b.url));
  return ranked[0]??null;
}

export function siteAnswerTrained(pages,question){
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
  return {
    status:'grounded_excerpt',answer:top.excerpt,
    sources:ranked.map(({url,title,score})=>({url,title,score})),
    engine:'garciloga-native-statistical-v2',generative:false,
    learning:{passages:model.documents,vocabulary:model.vocabulary}
  };
}
