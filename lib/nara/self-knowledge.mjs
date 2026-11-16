/**
 * Nara's self-knowledge: «¿qué sabes?» and «¿qué no sabes?» answered from its
 * OWN index (indexed pages, covered topics, last update, hit rate), never from
 * claims. Pure functions over rows the route reads with the service role from
 * nara_site_pages, nara_source_votes and nara_question_memory. No private data.
 */
const DAY=86_400_000;
export const MIN_VOTES_FOR_RATE=20;
export const STALE_AFTER_DAYS=30;

const cleanTitle=title=>String(title||'').split(' · ')[0].trim();
const sample=(items,limit)=>items.slice(0,limit);
const dateEs=iso=>new Date(iso).toLocaleDateString('es-MX',{year:'numeric',month:'long',day:'numeric',timeZone:'UTC'});

/** @param rows [{url,title,last_checked_at}] */
export function summarizeIndex(rows,{now=Date.now()}={}){
  const pages=(Array.isArray(rows)?rows:[]).filter(r=>typeof r?.url==='string'&&typeof r?.title==='string');
  const guides=pages.filter(p=>/^https:\/\/garciloga\.com\/guias\/[a-z0-9-]+$/.test(p.url));
  const others=pages.filter(p=>!guides.includes(p)&&p.url!=='https://garciloga.com/guias');
  const times=pages.map(p=>Date.parse(p.last_checked_at)).filter(Number.isFinite);
  return {
    pages:pages.length,
    guidePages:guides.length,
    guideTopics:[...new Set(guides.map(p=>cleanTitle(p.title)))].sort((a,b)=>a.localeCompare(b,'es')),
    otherTopics:[...new Set(others.map(p=>cleanTitle(p.title)))].filter(Boolean).sort((a,b)=>a.localeCompare(b,'es')),
    lastCheckedAt:times.length?new Date(Math.max(...times)).toISOString():null,
    stalePages:pages.length-times.length+times.filter(t=>t>now||now-t>STALE_AFTER_DAYS*DAY).length
  };
}

/** @param rows [{helpful_count,not_helpful_count,vote_day}] aggregated anonymous votes */
export function summarizeFeedback(rows,{now=Date.now(),days=90}={}){
  const since=now-days*DAY;
  let helpful=0,notHelpful=0;
  for(const row of Array.isArray(rows)?rows:[]){
    const day=Date.parse(row?.vote_day);
    if(!Number.isFinite(day)||day<since||day>now)continue;
    helpful+=Math.max(0,Number(row?.helpful_count)||0);
    notHelpful+=Math.max(0,Number(row?.not_helpful_count)||0);
  }
  const total=helpful+notHelpful;
  return {helpful,notHelpful,total,days,rate:total>=MIN_VOTES_FOR_RATE?helpful/total:null};
}

/** Most frequent remembered gaps. Rows seen fewer than `min` times are never shown. */
export function summarizeGaps(rows,{min=3,limit=5}={}){
  return (Array.isArray(rows)?rows:[])
    .filter(r=>typeof r?.question_text==='string'&&Number(r.times_asked)>=min)
    .sort((a,b)=>Number(b.times_asked)-Number(a.times_asked)||a.question_text.localeCompare(b.question_text))
    .slice(0,limit).map(r=>({text:r.question_text,times:Number(r.times_asked)}));
}

const rateText=feedback=>feedback.rate===null
  ?`Todavía no tengo suficientes valoraciones para calcular la proporción de votos positivos (hay ${feedback.total} en los últimos ${feedback.days} días; necesito al menos ${MIN_VOTES_FOR_RATE}). No es una medición de precisión.`
  :`La proporción de votos positivos de los últimos ${feedback.days} días es ${Math.round(feedback.rate*100)} % (${feedback.helpful} «Me sirvió» de ${feedback.total}). Es una valoración de utilidad, no una medición de precisión.`;

/**
 * kind: 'sabes' | 'no_sabes'. Text is built only from the index summary.
 * @returns {{answer:string,facts:object}}
 */
export function describeKnowledge(kind,{index,feedback,gaps=[]}){
  if(!index||index.pages===0)return {
    answer:'Todavía no tengo páginas públicas indexadas, así que por ahora no puedo responder preguntas sobre Garciloga. Una persona del equipo puede ayudarte desde Soporte.',
    facts:{pages:0}
  };
  const updated=index.lastCheckedAt?`La verificación más reciente fue el ${dateEs(index.lastCheckedAt)}.`:'No tengo la fecha de mi última verificación.';
  if(kind==='sabes'){
    const lines=[
      `Tengo ${index.pages} páginas públicas de Garciloga indexadas, ${index.guidePages} de ellas guías de uso. ${updated}`,
      index.guideTopics.length?`Puedo explicarte cómo usar la plataforma en estos temas: ${sample(index.guideTopics,12).join('; ')}${index.guideTopics.length>12?` y ${index.guideTopics.length-12} más`:''}.`:'',
      index.otherTopics.length?`También conozco estas páginas públicas: ${sample(index.otherTopics,8).join('; ')}${index.otherTopics.length>8?` y ${index.otherTopics.length-8} más`:''}.`:'',
      index.stalePages?`${index.stalePages} páginas tienen una verificación antigua o sin fecha válida; estar indexadas no significa que estén actualizadas.`:'',
      'Evalúo cada respuesta por coincidencia con extractos citados de fuentes públicas. No he medido aquí un porcentaje de precisión.',
      rateText(feedback)
    ].filter(Boolean);
    return {answer:lines.join('\n'),facts:{pages:index.pages,guidePages:index.guidePages,lastCheckedAt:index.lastCheckedAt,rate:feedback.rate}};
  }
  const lines=[
    'No sé nada que no esté en las páginas públicas verificadas de Garciloga. En concreto, no puedo ver ni responder:',
    '• datos de tu cuenta, de tus compañeros o de tu empresa (saldos, solicitudes, horarios, documentos);',
    '• políticas internas de tu empresa: eso lo define Recursos Humanos de tu empresa;',
    '• precios o condiciones que no estén publicados;',
    '• contraseñas, claves o datos de pago: no los escribas aquí.',
    index.stalePages>0?`Además, ${index.stalePages} de mis ${index.pages} páginas ${index.stalePages===1?'lleva':'llevan'} más de ${STALE_AFTER_DAYS} días sin verificarse y ${index.stalePages===1?'puede':'pueden'} estar desactualizada${index.stalePages===1?'':'s'}.`:'',
    // Learning phrases are never disclosed to other users, even above a repetition threshold.
    rateText(feedback)
  ].filter(Boolean);
  return {answer:lines.join('\n'),facts:{pages:index.pages,stalePages:index.stalePages,gaps:gaps.length}};
}

/**
 * Intent detection for self-knowledge questions (normalized, unaccented text).
 * Anchored on purpose: «¿qué sabes de Prisma?» is a normal question, not «¿qué sabes?».
 */
const LEAD='(?:(?:oye|nara|y|dime|entonces) )*';
const TAIL='(?: nara| tu| exactamente| en realidad| hoy| de verdad)*';
const SABES=new RegExp('^'+LEAD+'(?:que (?:cosas |temas )?(?:sabes|conoces|cubres|manejas|puedes responder)|de que (?:puedes |sabes )?hablar|con que (?:me )?puedes ayudar(?:me)?|que temas (?:manejas|cubres|conoces))'+TAIL+'$');
const NO_SABES=new RegExp('^'+LEAD+'(?:que (?:cosas )?no (?:sabes|puedes responder|conoces|cubres|puedes hacer)|que desconoces|cuales son tus limites|que limitaciones tienes)'+TAIL+'$');
export function selfKnowledgeIntent(normalized){
  const text=String(normalized||'').trim();
  if(NO_SABES.test(text))return 'no_sabes';
  if(SABES.test(text))return 'sabes';
  if(/^(?:que temas puedes resolver|que paginas tienes indexadas|cuando se actualizaron tus fuentes|como evaluas la calidad de tus respuestas)$/.test(text))return 'sabes';
  return null;
}
