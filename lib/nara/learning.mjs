/**
 * Nara's language learning (Layer 1): statistics and rules over REDACTED, anonymous
 * questions and anonymous votes. It only PROPOSES; nothing here changes production.
 * The owner approves by copying entries into lib/nara/learned-lexicon.mjs in a reviewed commit.
 *
 * Inputs hold no user id, tenant or raw text:
 *   questions: [{question_text,times_asked}]   (nara_question_memory)
 *   votes:     [{source_url,vote_day,helpful_count,not_helpful_count}]  (nara_source_votes)
 */
import {normalizeText} from './site-brain.mjs';
import {lexicalTokens,querySiteCorpus,siteAnswerTrained,trainSiteCorpus} from './site-retrieval-v2.mjs';
import {PLACEHOLDERS} from './question-memory.mjs';
import {MAX_ALTERNATIVES,WEIGHT_MAX,WEIGHT_MIN} from './learned-lexicon.mjs';

export const MIN_REPORT_COUNT=3;     // Repetition threshold; not k-anonymity or proof of distinct people.
export const MIN_VOTES_FOR_WEIGHT=20;
const PLACEHOLDER_SET=new Set(Object.values(PLACEHOLDERS));
// Everyday verbs say nothing about the topic; proposing synonyms for them only adds noise.
const GENERIC_VERBS=new Set('veo ver ves hago hacer hace puedo poder tengo tener quiero querer pongo poner saco sacar uso usar busco buscar encuentro encontrar necesito'.split(' '));
const wordsOf=text=>normalizeText(text).split(' ').filter(w=>w&&!PLACEHOLDER_SET.has(w));
const questionText=text=>wordsOf(text).join(' ');
const jaccard=(a,b)=>{
  if(!a.size||!b.size)return 0;
  let shared=0;for(const x of a)if(b.has(x))shared++;
  return shared/(a.size+b.size-shared);
};

/** Groups similar questions (stemmed-term Jaccard). Most frequent phrasing leads each group. */
export function clusterQuestions(rows,{threshold=0.6}={}){
  const items=(Array.isArray(rows)?rows:[])
    .filter(r=>typeof r?.question_text==='string'&&Number(r.times_asked)>=1)
    .map(r=>({text:questionText(r.question_text),count:Number(r.times_asked)}))
    .filter(r=>r.text)
    .sort((a,b)=>b.count-a.count||a.text.localeCompare(b.text));
  const clusters=[];
  for(const item of items){
    const tokens=new Set(lexicalTokens(item.text));
    if(!tokens.size)continue;
    const home=clusters.find(c=>jaccard(c.tokens,tokens)>=threshold);
    if(home){home.variants.push(item);home.total+=item.count;for(const t of tokens)home.allTokens.add(t);}
    else clusters.push({representative:item.text,tokens,allTokens:new Set(tokens),variants:[item],total:item.count});
  }
  return clusters.sort((a,b)=>b.total-a.total||a.representative.localeCompare(b.representative)).map(c=>({
    representative:c.representative,total:c.total,variants:c.variants,tokens:[...c.allTokens].sort()
  }));
}

const surfaceFor=(stem,text)=>wordsOf(text).find(w=>lexicalTokens(w)[0]===stem)||stem;

/**
 * Proposes «question word → public-site word» equivalences. A candidate is kept only if,
 * with it, the question is answered from the SAME page that answers the question without
 * the unknown word (counterfactual retrieval check). Never applied automatically.
 */
export function proposeSynonyms(clusters,pages,{minCount=MIN_REPORT_COUNT,existing=[]}={}){
  const model=trainSiteCorpus(pages);
  const proposals=[];
  const already=new Set(existing.map(([term])=>term));
  for(const cluster of clusters){
    if(cluster.total<minCount)continue;
    const stems=lexicalTokens(cluster.representative);
    if(stems.length<2)continue;
    // Counterfactual: which question word, when dropped, makes the question answerable?
    const blocking=[];
    for(const stem of stems){
      const without=wordsOf(cluster.representative).filter(w=>lexicalTokens(w)[0]!==stem).join(' ');
      const base=querySiteCorpus(model,without,1);
      if(base.length)blocking.push({stem,word:surfaceFor(stem,cluster.representative),df:model.df.get(stem)||0,target:base[0]});
    }
    // A single phrasing cannot tell the concept word from the verb, so up to two candidates are
    // proposed, strongest first, each labelled with how many other phrasings confirm it.
    blocking.sort((a,b)=>b.target.score-a.target.score||a.df-b.df||a.stem.localeCompare(b.stem));
    for(const block of blocking.slice(0,2)){
      if(already.has(block.word)||GENERIC_VERBS.has(block.word))continue;
      const target=block.target;
      // Equivalents come only from the excerpt that actually answers, never from the whole page.
      const asked=new Set(stems);
      const scored=new Map();
      for(const word of wordsOf(target.excerpt)){
        const token=lexicalTokens(word)[0];
        if(!token||asked.has(token)||token.length<4)continue;
        const df=model.df.get(token)||0;
        if(!df||df>model.documents*0.3)continue;
        const entry=scored.get(token)||{word,score:0};
        entry.score+=Math.log(1+model.documents/df);
        scored.set(token,entry);
      }
      const candidates=[...scored.values()].sort((a,b)=>b.score-a.score||a.word.localeCompare(b.word)).slice(0,10);
      const verified=[];
      for(const {word:surface} of candidates){
        const answer=siteAnswerTrained(pages,cluster.representative+'?',{synonyms:{[block.word]:[surface]}});
        if(answer.status==='grounded_excerpt'&&answer.sources[0]?.url===target.url)verified.push(surface);
        if(verified.length>=3)break;
      }
      if(!verified.length)continue;
      // Do the OTHER phrasings of this group that use the same word also get answered with the first equivalent?
      const withWord=cluster.variants.filter(v=>wordsOf(v.text).includes(block.word));
      const confirmed=withWord.filter(v=>{
        const a=siteAnswerTrained(pages,v.text+'?',{synonyms:{[block.word]:[verified[0]]}});
        return a.status==='grounded_excerpt'&&a.sources[0]?.url===target.url;
      }).length;
      proposals.push({term:block.word,equivalents:verified,asked:cluster.total,
        example:cluster.representative,source:target.url,
        phrasings:withWord.length,confirmed,
        confidence:withWord.length>=2&&confirmed/withWord.length>=0.5?'alta':'baja',
        check:'Con este equivalente la pregunta se responde desde la misma página y el mismo extracto que sin esa palabra.'});
    }
  }
  const rank={alta:0,baja:1};
  return proposals.sort((a,b)=>rank[a.confidence]-rank[b.confidence]||b.asked-a.asked||a.term.localeCompare(b.term));
}

/**
 * Frequent unanswered questions that no synonym fixes → candidate guides.
 * `nearest` is the public page whose title shares the most terms (to extend instead of duplicate).
 */
export function proposeGuideCandidates(clusters,pages,{minCount=MIN_REPORT_COUNT,solved=new Set()}={}){
  return clusters.filter(c=>c.total>=minCount&&!solved.has(c.representative)).map(cluster=>{
    const wanted=new Set(lexicalTokens(cluster.representative));
    const nearest=(Array.isArray(pages)?pages:[]).map(page=>({
      url:page.url,title:String(page.title||'').split(' · ')[0],
      overlap:lexicalTokens(page.title||'').filter(t=>wanted.has(t)).length
    })).filter(x=>x.overlap>0).sort((a,b)=>b.overlap-a.overlap||a.url.localeCompare(b.url))[0]||null;
    return {question:cluster.representative,asked:cluster.total,variants:cluster.variants.length,
      nearest,action:nearest?'ampliar la guía más cercana con esta pregunta':'escribir una guía nueva'};
  });
}

/** Bounded, shrunk ranking weight from anonymous votes. 1 = unchanged. */
export function weightFromVotes(helpful,notHelpful,{min=MIN_VOTES_FOR_WEIGHT,prior=10}={}){
  const n=helpful+notHelpful;
  if(n<min)return 1;
  const raw=1+0.2*((helpful-notHelpful)/(n+prior));
  return Number(Math.min(WEIGHT_MAX,Math.max(WEIGHT_MIN,raw)).toFixed(3));
}

/** Per-source ratings and proposed weights. The 'none' source (no page shown) is excluded. */
export function proposeSourceWeights(rows,{now=Date.now(),days=90}={}){
  const since=now-days*86_400_000;
  const bySource=new Map();
  for(const row of Array.isArray(rows)?rows:[]){
    if(typeof row?.source_url!=='string'||row.source_url==='none')continue;
    const day=Date.parse(row.vote_day);
    if(!Number.isFinite(day)||day<since||day>now)continue;
    const entry=bySource.get(row.source_url)||{url:row.source_url,helpful:0,notHelpful:0};
    entry.helpful+=Math.max(0,Number(row.helpful_count)||0);
    entry.notHelpful+=Math.max(0,Number(row.not_helpful_count)||0);
    bySource.set(row.source_url,entry);
  }
  return [...bySource.values()].map(entry=>{
    const total=entry.helpful+entry.notHelpful;
    return {...entry,total,rate:total?entry.helpful/total:null,weight:weightFromVotes(entry.helpful,entry.notHelpful),
      enoughVotes:total>=MIN_VOTES_FOR_WEIGHT};
  }).sort((a,b)=>a.weight-b.weight||b.total-a.total||a.url.localeCompare(b.url));
}

/** The owner-facing report. Markdown for reading, JSON ready to paste into learned-lexicon.mjs. */
export function buildReport({clusters,synonyms,guides,weights,meta}){
  const pct=value=>value===null?'—':Math.round(value*100)+' %';
  const poor=weights.filter(w=>w.enoughVotes&&w.weight<1);
  const lines=[
    '# Nara · propuestas de aprendizaje',
    '',
    `Generado: ${meta.generatedAt} · Páginas usadas para verificar: ${meta.pages} (${meta.pagesSource})`,
    `Preguntas agrupadas: ${meta.questionRows} registros → ${clusters.length} grupos · umbral de reporte: ${meta.minCount} veces`,
    '',
    '> **Nada de esto está publicado.** Son propuestas. Para aprobar una, cópiala a `lib/nara/learned-lexicon.mjs` (sinónimos/pesos) o escribe la guía en `lib/usage-guides/`, y entra a producción por un PR revisado.',
    '> Los datos son anónimos: sin usuario, sin empresa, texto redactado y contadores.',
    '',
    '## 1. Preguntas frecuentes sin respuesta → guías candidatas',
    ''
  ];
  if(!guides.length)lines.push('_Sin preguntas que superen el umbral._');
  for(const g of guides)lines.push(`- **${g.asked}×** «${g.question}» (${g.variants} formulaciones) → ${g.action}${g.nearest?`: «${g.nearest.title}» (${g.nearest.url})`:''}`);
  lines.push('','## 2. Sinónimos sugeridos','');
  if(!synonyms.length)lines.push('_Ningún sinónimo verificado._');
  else{
    lines.push('| Palabra de la persona | Palabra del sitio | Veces | Confianza | Ejemplo | Fuente |','|---|---|---|---|---|---|');
    for(const s of synonyms)lines.push(`| ${s.term} | ${s.equivalents.join(', ')} | ${s.asked} | ${s.confidence} (${s.confirmed}/${s.phrasings} formulaciones) | «${s.example}» | ${s.source} |`);
    lines.push('','Cada fila se verificó: con el equivalente, la pregunta se responde desde la misma página y extracto que sin esa palabra. Confianza «baja» = una sola formulación; revísala con criterio antes de aprobar (el verbo y el sustantivo de una pregunta son indistinguibles con una sola frase).');
  }
  lines.push('','## 3. Fuentes con mala calificación','');
  if(!poor.length)lines.push(`_Ninguna fuente tiene ${MIN_VOTES_FOR_WEIGHT}+ votos con balance negativo._`);
  else{
    lines.push('| Fuente | Me sirvió | No me sirvió | Votos positivos | Peso propuesto |','|---|---|---|---|---|');
    for(const w of poor)lines.push(`| ${w.url} | ${w.helpful} | ${w.notHelpful} | ${pct(w.rate)} | ${w.weight} |`);
    lines.push('','Un peso < 1 baja esa fuente en el ranking (rango 0.8–1.2). Primero conviene revisar y mejorar la guía.');
  }
  const proposal={
    version:meta.generatedAt.slice(0,10),
    synonyms:synonyms.filter(s=>s.confidence==='alta').map(s=>[s.term,s.equivalents]),
    sourceWeights:Object.fromEntries(weights.filter(w=>w.enoughVotes&&w.weight!==1).map(w=>[w.url,w.weight]))
  };
  lines.push('','## Propuesta lista para aprobar (copiar a lib/nara/learned-lexicon.mjs)','','```json',JSON.stringify(proposal,null,2),'```','');
  return {markdown:lines.join('\n'),proposal};
}
