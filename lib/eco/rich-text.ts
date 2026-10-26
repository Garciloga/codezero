/**
 * Formato enriquecido mínimo y seguro para Studio, Knowledge Hub y demás módulos. Se convierte en bloques
 * que React pinta como texto: nunca HTML crudo. Sintaxis: «## Título», «- viñeta», «1. paso», «> nota»,
 * **negrita**, _cursiva_, [texto](https://…) y ![descripción](asset:<id>) para imágenes subidas.
 */
export type Inline={t:"text"|"b"|"i";v:string}|{t:"a";v:string;href:string};
export type Block={t:"h2"|"h3"|"p"|"quote";c:Inline[]}|{t:"ul"|"ol";items:Inline[][]}|{t:"img";alt:string;asset:string};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function inline(src:string):Inline[]{
 const out:Inline[]=[];const re=/\*\*([^*]+)\*\*|_([^_]+)_|\[([^\]]{1,200})\]\((https:\/\/[^\s)<>"]{1,500})\)/g;let last=0,m:RegExpExecArray|null;
 while((m=re.exec(src))){if(m.index>last)out.push({t:"text",v:src.slice(last,m.index)});
  if(m[1])out.push({t:"b",v:m[1]});else if(m[2])out.push({t:"i",v:m[2]});else out.push({t:"a",v:m[3],href:m[4]});last=re.lastIndex;}
 if(last<src.length)out.push({t:"text",v:src.slice(last)});
 return out;
}
export function parseRich(text:string):Block[]{
 const blocks:Block[]=[];let para:string[]=[];let list:{t:"ul"|"ol";items:Inline[][]}|null=null;
 const flush=()=>{if(para.length){blocks.push({t:"p",c:inline(para.join(" "))});para=[];}if(list){blocks.push(list);list=null;}};
 for(const raw of text.replace(/\r/g,"").split("\n")){const l=raw.trim();
  if(!l){flush();continue;}
  let m:RegExpMatchArray|null;
  if((m=l.match(/^(#{2,3})\s+(.+)$/))){flush();blocks.push({t:m[1].length===2?"h2":"h3",c:inline(m[2])});continue;}
  if((m=l.match(/^!\[([^\]]{0,200})\]\(asset:([0-9a-f-]{36})\)$/i))&&UUID.test(m[2])){flush();blocks.push({t:"img",alt:m[1],asset:m[2].toLowerCase()});continue;}
  if((m=l.match(/^>\s?(.*)$/))){flush();blocks.push({t:"quote",c:inline(m[1])});continue;}
  const bullet=l.match(/^[-*]\s+(.+)$/),num=l.match(/^\d{1,3}[.)]\s+(.+)$/);
  if(bullet||num){const t=bullet?"ul":"ol";if(para.length){blocks.push({t:"p",c:inline(para.join(" "))});para=[];}
   if(list&&list.t!==t){blocks.push(list);list=null;}list??={t,items:[]};list.items.push(inline((bullet??num)![1]));continue;}
  if(list){blocks.push(list);list=null;}para.push(l);
 }
 flush();return blocks;
}
