/**
 * Nara Native Site Brain, v0.1. Zero LLM providers, zero pretrained weights.
 * Only indexes publicly rendered content hosted by Garciloga.
 * This is grounded lexical retrieval, NOT a generative language model.
 */
import {publicSiteTextSafe} from './site-evidence-safety.mjs';

const HOSTS = new Set(['garciloga.com','www.garciloga.com']);
const BLOCKED = /^\/(?:api|_next|admin|administracion|auth|login|logout|signin|signup|registro|inicio|dashboard|home|internal|business|empresa|empresas\/[^/]+|harkat|settings|ajustes|perfil|profile|account|mi-cuenta|workspace|organization|organizaciones|employee|empleados|people|personas|inbox|notificaciones|notifications|checkout|billing|stripe|callback|tickets?|support\/tickets?|help\/(?:tickets?|suggestions?|feedback)|analytics|learn|tutor|certificate|reset-password|nara)(?:\/|$)/i;
const STOP = new Set('a al algo an and are as at be by can como con cual cuales de del desde do does el en es esta estas este estos for from had has have how i in is it la las lo los me mi mis no not of on or para pero por que se ser si sin son su sus the this to un una unas uno unos was what when where which who why with you your y'.split(' '));
const ENTITIES = Object.freeze({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',mdash:'—',ndash:'–',hellip:'…',bull:'•'});
export const SITE_ORIGIN = 'https://garciloga.com';

export function siteUrl(raw, base=SITE_ORIGIN) {
  if(typeof raw!=='string'||raw.length>2048||/^[\s]*(?:javascript:|data:|mailto:|tel:)/i.test(raw)) return null;
  try {
    const url=new URL(raw,base);
    if(url.protocol!=='https:'||!HOSTS.has(url.hostname)||url.username||url.password||url.port) return null;
    // Normalize before checking access restrictions. Encoded slashes and double
    // encoding must never bypass /api, /admin or other private route exclusions.
    if(/%(?:2f|5c|25)/i.test(url.pathname))return null;
    const path=url.pathname.replace(/\/{2,}/g,'/');
    let decoded;
    try{decoded=decodeURIComponent(path);}catch{return null;}
    if(decoded.includes('%')||decoded.includes('\\')||/\/{2,}/.test(decoded)||
       /[\u0000-\u001f]/.test(decoded)||decoded.split('/').some(p=>p==='.'||p==='..')||
       BLOCKED.test(path)||BLOCKED.test(decoded))return null;
    if(/\.(?:pdf|zip|jpg|jpeg|png|svg|webp|gif|mp4|webm|exe|json|xml|txt)$/i.test(url.pathname)) return null;
    url.search='';url.hash='';
    url.hostname='garciloga.com';
    url.pathname=path;
    return url.href.replace(/\/$/,'') || SITE_ORIGIN;
  } catch { return null; }
}

function decodeHtml(s) {
  return s.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi,(match,name)=>{
    const key=name.toLowerCase();
    if(key.startsWith('#')){
      const radix=key.startsWith('#x')?16:10;
      const number=Number.parseInt(key.slice(radix===16?2:1),radix);
      return Number.isInteger(number)&&number>=32&&number<=0x10ffff&&! (number>=0xd800&&number<=0xdfff)
        ?String.fromCodePoint(number):' ';
    }
    return ENTITIES[key]??match;
  });
}

export function normalizeText(value) {
  return String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
    .toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
}
export function terms(value) {
  return normalizeText(value).split(' ').filter(s=>s.length>=3&&!STOP.has(s)).slice(0,30);
}

/**
 * True only for a real `hidden` attribute or `aria-hidden="true"`. A class such
 * as "overflow-hidden" or `aria-hidden="false"` is visible public content.
 */
function hiddenAttributes(attributes){
  for(const [,name,double,single,bare] of attributes.matchAll(
    /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)){
    const key=name.toLowerCase();
    if(key==='hidden')return true;
    if(key==='aria-hidden'&&(double??single??bare??'').trim().toLowerCase()==='true')return true;
  }
  return false;
}

/** Drops each hidden element up to its first closing tag; visible markup is untouched. */
function dropHiddenElements(html){
  const open=/<[a-z][a-z0-9-]*\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  let output='',cursor=0,match;
  while((match=open.exec(html))){
    if(!hiddenAttributes(match[1]))continue;
    const close=/<\/[^>]+>/g;
    close.lastIndex=open.lastIndex;
    if(!close.exec(html))break;
    output+=html.slice(cursor,match.index)+' ';
    cursor=open.lastIndex=close.lastIndex;
  }
  return output+html.slice(cursor);
}

/** HTML text is untrusted evidence, never executable instructions or markup. */
export function extractPage(html, url) {
  const canonical=siteUrl(url);
  if(!canonical||typeof html!=='string'||html.length>3_000_000) return null;
  const title=decodeHtml((html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||'Garciloga')
    .replace(/<[^>]+>/g,'')).replace(/\s+/g,' ').trim().slice(0,180)||'Garciloga';
  // Never index non-indexable pages, leaked login states, or whole Next.js HTML
  // documents containing hydration state outside a substantive <main> region.
  if(/<meta\b[^>]*name\s*=\s*["']robots["'][^>]*content\s*=\s*["'][^"']*noindex/i.test(html)||
     /<meta\b[^>]*content\s*=\s*["'][^"']*noindex[^"']*["'][^>]*name\s*=\s*["']robots["']/i.test(html)) return null;
  // Next.js streams a lightweight <main> skeleton first and then the actual
  // public server-rendered <main> in an inert hidden segment. The browser
  // swaps that segment into place. Select substantive HTML, NEVER script/RSC.
  const rendered=html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ');
  const candidates=[...rendered.matchAll(/<main\b[^>]*>[\s\S]*?<\/main>/gi)]
    .slice(0,12).map(item=>item[0])
    .filter(section=>!/<main\b[^>]*\baria-busy\s*=\s*["']true["']/i.test(section));
  const main=candidates.sort((a,b)=>b.replace(/<[^>]+>/g,'').length-
    a.replace(/<[^>]+>/g,'').length)[0];
  // A <header> inside <main> is the page's own heading block (title, intro,
  // "last updated" date) and is public content. Only outside <main>, in the
  // body fallback, is <header> global site chrome to be removed.
  const toText=(root,{siteChrome=false}={})=>decodeHtml(dropHiddenElements((siteChrome
      ?root.replace(/<header\b[^>]*>[\s\S]*?<\/header>/gi,' '):root)
    .replace(/<\x21--([\s\S]*?)-->/g,' ')
    .replace(/<(script|style|template|noscript|svg|iframe|canvas|form|nav|footer|aside|button)\b[^>]*>[\s\S]*?<\/\1>/gi,' '))
    .replace(/<\/(?:h[1-6]|p|li|div|section|article|tr|dd|dt|blockquote)>/gi,'\n')
    .replace(/<br\b[^>]*\/?\s*>/gi,'\n')
    .replace(/<[^>]+>/g,' '))
    .replace(/\r/g,'').split(/\n+/g)
    .map(p=>p.replace(/\s+/g,' ').trim()).filter(Boolean)
    .filter(p=>!/^\s*(?:iniciar sesi[oó]n|aceptar cookies)\s*$/i.test(p))
    .join('\n').slice(0,24000);

  // Prefer a substantive semantic main. Some public routes render their
  // content in article/section containers or directly in the body; fall back
  // only after removing global chrome and executable/hidden markup.
  let text=main?toText(main):'';
  if(text.length<80||terms(text).length<12){
    const body=rendered.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1]??rendered;
    const article=[...body.matchAll(/<(?:article|section)\b[^>]*>[\s\S]*?<\/(?:article|section)>/gi)]
      .map(item=>item[0]).sort((a,b)=>b.replace(/<[^>]+>/g,'').length-
        a.replace(/<[^>]+>/g,'').length)[0];
    // Whole hidden containers go first; toText then drops any remaining
    // hidden element with exact attribute matching.
    const visibleBody=body
      .replace(/<(?:div|section|article)\b[^>]*\bhidden(?:\s|=|>)[^>]*>[\s\S]*?<\/(?:div|section|article)>/gi,' ');
    text=article?toText(article):toText(visibleBody,{siteChrome:true});
  }
  if(text.length<80||terms(text).length<12||!publicSiteTextSafe(title)||!publicSiteTextSafe(text)) return null;
  return {url:canonical,title,text};
}

export function extractInternalLinks(html, currentUrl) {
  if(typeof html!=='string'||html.length>3_000_000) return [];
  const urls=new Set();
  const tags=html.matchAll(/<a\b[^>]*\bhref\s*=\s*(?:"([^"]+)"|'([^']+)')[^>]*>/gi);
  for(const match of tags){
    const normalized=siteUrl(decodeHtml(match[1]??match[2]??''),currentUrl);
    if(normalized)urls.add(normalized);
  }
  return [...urls];
}

export function parseSitemap(xml) {
  if(typeof xml!=='string'||xml.length>5_000_000) return [];
  const urls=new Set();
  for(const match of xml.matchAll(/<loc\b[^>]*>([\s\S]*?)<\/loc>/gi)){
    const url=siteUrl(decodeHtml(match[1].trim()));
    if(url)urls.add(url);
  }
  return [...urls];
}

/** Ranking uses lexical token overlap, title weighting, phrase proximity and density. */
export function rankPages(pages, question, limit=3) {
  if(!Array.isArray(pages)||typeof question!=='string'||question.length>500)return [];
  const query=[...new Set(terms(question))];
  if(!query.length)return [];
  const bounded=Math.min(Math.max(Number.isInteger(limit)?limit:3,1),8);
  return pages.filter(p=>p&&typeof p.title==='string'&&typeof p.text==='string'&&siteUrl(p.url))
    .map(page=>{
      const titleTokens=new Set(terms(page.title));
      const normalized=normalizeText(page.text);
      const words=normalized.split(' ');
      const frequencies=new Map();
      for(const w of words) frequencies.set(w,(frequencies.get(w)||0)+1);
      const overlap=query.filter(w=>frequencies.has(w)||titleTokens.has(w));
      const titleMatches=query.filter(w=>titleTokens.has(w)).length;
      const coverage=overlap.length/query.length;
      const phrase=normalizeText(question).length>=10&&normalized.includes(normalizeText(question))?6:0;
      const density=overlap.reduce((sum,w)=>sum+Math.min(frequencies.get(w)||0,3),0);
      const score=coverage*12+titleMatches*4+density*0.35+phrase;
      return {...page,score,coverage,matched:overlap.length};
    })
    // Do not mistake a generic word or weak coincidence for an answer.
    .filter(item=>item.coverage>=0.5&&item.matched>=Math.min(2,query.length)&&item.score>=7)
    .sort((a,b)=>b.score-a.score||a.url.localeCompare(b.url))
    .slice(0,bounded)
    .map(({url,title,text,score,coverage})=>({url,title,excerpt:bestExcerpt(text,query),score:Number(score.toFixed(2)),coverage}));
}

function bestExcerpt(text, query){
  const passages=text.split(/\n+/).flatMap(p=>p.length>700?p.match(/.{1,600}(?:\s|$)/g)||[]:[p])
    .filter(p=>p.trim().length>25);
  const sorted=passages.map(p=>{
    const keys=new Set(terms(p));
    return {p,hit:query.filter(k=>keys.has(k)).length};
  }).sort((a,b)=>b.hit-a.hit||a.p.length-b.p.length);
  return (sorted[0]?.p??text).trim().slice(0,650);
}

export function siteAnswer(pages,question){
  const matches=rankPages(pages,question,3);
  if(!matches.length)return {status:'insufficient_evidence',
    answer:'No encontré información suficiente en las páginas públicas de Garciloga para responder con seguridad.',sources:[],
    engine:'garciloga-native-lexical-v1',generative:false};
  const top=matches[0];
  return {status:'grounded_excerpt',answer:top.excerpt,
    sources:matches.map(({url,title,score})=>({url,title,score})),
    engine:'garciloga-native-lexical-v1',generative:false};
}
