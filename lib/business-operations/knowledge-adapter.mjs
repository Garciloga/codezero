// Adaptador entre Business Knowledge y Nara de empresa (/api/nara/empresa). NO importa Nara.
// Contrato: sólo artículos publicados y visibles para la persona (RLS de su sesión), con cita literal.
import {articleFreshness} from './domain.mjs';
export const KNOWLEDGE_ADAPTER_VERSION='business-ops-knowledge/2';

// Palabras que no aportan evidencia: con ellas, exigir todas las palabras de la pregunta no encontraba casi nada.
const STOP=new Set(('a al algo ante and are as at be by como con cual cuales cuando cuanto cuanta cuantos cuantas de debe debo del desde do does donde el ella en entre es esta este esto estas estos for from ha hace hacer hacemos haces hago hay have how i in is it la las le lo los mas me mi mis must my need necesito no nos nuestra nuestro o of on or our para pero por porque puede puedo que quien quienes se should si sin sobre su sus the there this to tengo tiene tu un una uno unas unos we what when where which who why with y ya yo you your quiero saber explicame dime tell about can empresa company nara').split(' '));
const fold=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
/** Raíz simple para singular/plural; la búsqueda es por prefijo. */
const stem=w=>w.length>5&&w.endsWith('es')?w.slice(0,-2):w.length>4&&w.endsWith('s')?w.slice(0,-1):w;

/** Palabras con significado de la pregunta, sin acentos, sin repetir. */
export function questionTerms(question){
 const words=fold(question).replace(/[^\p{L}\p{N}\s]/gu,' ').split(/\s+/).filter(w=>w.length>1&&!STOP.has(w));
 return [...new Set(words.map(stem))].slice(0,8);
}
const ACCENT={a:'á',e:'é',i:'í',o:'ó',u:'ú'};
/** El índice 'simple' de Postgres distingue acentos: se prueba la palabra sin acento y con acento en cada vocal, y ñ. */
export function accentVariants(term){
 const out=new Set([term]);
 [...term].forEach((ch,i)=>{const alt=ACCENT[ch]??(ch==='n'?'ñ':null);if(alt)out.add(term.slice(0,i)+alt+term.slice(i+1));});
 return [...out];
}
/** to_tsquery('simple') segura: los términos sólo contienen letras y números. */
export function knowledgeQuery(terms,mode){
 return terms.map(t=>'('+accentVariants(t).map(v=>v+':*').join('|')+')').join(mode==='all'?' & ':' | ');
}
const words=text=>fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const hits=(terms,text)=>{const w=words(text);return terms.filter(t=>w.some(x=>x.startsWith(t)));};

/** Párrafo literal con más palabras de la pregunta; se corta en un espacio. */
export function bestExcerpt(body,terms,max=600){
 const parts=String(body??'').split(/\n\s*\n/).map(p=>p.replace(/[ \t]+/g,' ').trim()).filter(Boolean);
 if(!parts.length)return '';
 let best=0,score=-1;
 parts.forEach((p,i)=>{const n=hits(terms,p).length;if(n>score){score=n;best=i;}});
 let text=parts[best];
 // Un título corto sin su contenido no responde: se incluye el párrafo siguiente.
 while(text.length<80&&best+1<parts.length)text+='\n'+parts[++best];
 return text.length<=max?text:text.slice(0,max).replace(/\s+\S*$/,'')+'…';
}

/**
 * @param {(terms:string[],limit:number,mode:'all'|'any')=>Promise<any[]>} search búsqueda ya acotada por la RLS de la persona
 */
export function createKnowledgeAdapter(search){
 return {
  version:KNOWLEDGE_ADAPTER_VERSION,
  async query(ctx,question,{limit=5}={}){
   if(!ctx?.organizationId)throw Error('CONTEXT_REQUIRED');
   const terms=questionTerms(question),empty={version:KNOWLEDGE_ADAPTER_VERSION,results:[]};
   if(!terms.length)return empty;
   const max=Math.min(Math.max(limit,1),10),lead=Boolean(ctx.capabilities?.includes('knowledge.publish'));
   let rows=await search(terms,max,'all');
   if(terms.length>1&&rows.length<max){const seen=new Set(rows.map(r=>r.id));rows=[...rows,...(await search(terms,40,'any')).filter(r=>!seen.has(r.id))];}
   // Segunda barrera además de la RLS: organización, publicado y visibilidad.
   const visible=rows.filter(r=>r.organization_id===ctx.organizationId&&r.status==='published'&&(r.visibility==='organization'||(r.visibility==='leads'&&lead)));
   // Evidencia mínima: al menos la mitad de las palabras, y dos si la pregunta tiene dos o más.
   const need=Math.max(Math.min(2,terms.length),Math.ceil(terms.length/2));
   const results=visible.map(r=>{const title=hits(terms,r.title),all=new Set([...title,...hits(terms,r.body)]);return {r,matched:all.size,score:all.size/terms.length+title.length/terms.length/2};})
    .filter(x=>x.matched>=need).sort((a,b)=>b.score-a.score).slice(0,max).map(({r,matched})=>({
     id:r.id,title:r.title,kind:r.kind,department:r.department??null,version:r.current_version,
     stale:articleFreshness(r)==='stale',coverage:matched/terms.length,excerpt:bestExcerpt(r.body,terms)}))
    .filter(x=>x.excerpt);
   return {version:KNOWLEDGE_ADAPTER_VERSION,results};
  }
 };
}
