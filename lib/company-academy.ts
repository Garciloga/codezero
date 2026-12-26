/**
 * Bloque 3 · B3.3 · Academia privada por empresa. Contrato puro: formato de edición en texto (usable
 * en móvil), validación, contraste del color de acento y filtro por puesto. Garciloga sigue visible.
 */
export type Audience='all'|'employees'|'partners';
export type AcademyItem={section:string;kind:'activity'|'resource'|'note';activity_id?:number;title:string;body?:string;url?:string;positions:string[];audience?:Audience};
export const ACADEMY_LIMITS={items:200,section:80,title:160,body:4000,url:500,positions:20};

function luminance(hex:string){
 const c=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4);
 return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2];
}
export function contrastWithWhite(hex:string){return 1.05/(luminance(hex)+0.05);}
/** Accent must keep white button text readable (WCAG AA 4.5:1); otherwise the default theme is used. */
export function validAccent(v:unknown):string|null|false{
 if(v===null||v===undefined||v==='')return null;
 const hex=String(v).trim().toLowerCase();
 return /^#[0-9a-f]{6}$/.test(hex)&&contrastWithWhite(hex)>=4.5?hex:false;
}

const https=(v:string)=>{try{return new URL(v).protocol==='https:'&&v.length<=ACADEMY_LIMITS.url;}catch{return false;}};
/**
 * Text format, one element per line under "# Sección":
 *   - actividad: 12
 *   - recurso: Título | https://… | descripción opcional
 *   - nota: Título | texto
 * Optional suffixes: " [puestos: customer_success, onboarding]" limits an element to those roles and
 * " [para: partners]" or " [para: empleados]" limits it to partners or employees (B3.7).
 */
export function parseAcademyText(text:string,knownPositions:readonly string[]):{items:AcademyItem[]}|{error:string;line:number}{
 const items:AcademyItem[]=[];let section='';
 const lines=text.split('\n');
 for(const [n,raw] of lines.entries()){
  const line=raw.trim();if(!line)continue;
  if(line.startsWith('#')){section=line.replace(/^#+/,'').trim();if(section.length<2||section.length>ACADEMY_LIMITS.section)return {error:'SECTION',line:n+1};continue;}
  if(!section)return {error:'NO_SECTION',line:n+1};
  const m=line.match(/^-\s*(actividad|recurso|nota)\s*:\s*(.+)$/i);if(!m)return {error:'FORMAT',line:n+1};
  let rest=m[2];let positions:string[]=[];let audience:Audience='all';
  const a=rest.match(/\s*\[para:\s*(partners|empleados)\]\s*$/i);
  if(a){audience=a[1].toLowerCase()==='partners'?'partners':'employees';rest=rest.slice(0,a.index).trim();}
  const p=rest.match(/\s*\[puestos:\s*([^\]]*)\]\s*$/i);
  if(p){positions=p[1].split(',').map(s=>s.trim()).filter(Boolean);rest=rest.slice(0,p.index).trim();
   if(positions.length>ACADEMY_LIMITS.positions||positions.some(x=>!knownPositions.includes(x)))return {error:'POSITION',line:n+1};}
  if(!a){const again=rest.match(/\s*\[para:\s*(partners|empleados)\]\s*$/i);if(again){audience=again[1].toLowerCase()==='partners'?'partners':'employees';rest=rest.slice(0,again.index).trim();}}
  const kind=m[1].toLowerCase();
  if(kind==='actividad'){const id=Number(rest.trim());if(!Number.isSafeInteger(id)||id<1)return {error:'ACTIVITY',line:n+1};items.push({section,kind:'activity',activity_id:id,title:'Actividad '+id,positions,audience});}
  else{
   const [title,second,third]=rest.split('|').map(s=>s.trim());
   if(!title||title.length<3||title.length>ACADEMY_LIMITS.title)return {error:'TITLE',line:n+1};
   if(kind==='recurso'){if(!second||!https(second))return {error:'URL',line:n+1};if((third??'').length>ACADEMY_LIMITS.body)return {error:'BODY',line:n+1};items.push({section,kind:'resource',title,url:second,body:third||undefined,positions,audience});}
   else{const body=[second,third].filter(Boolean).join(' | ');if(body.length<10||body.length>ACADEMY_LIMITS.body)return {error:'BODY',line:n+1};items.push({section,kind:'note',title,body,positions,audience});}
  }
  if(items.length>ACADEMY_LIMITS.items)return {error:'TOO_MANY',line:n+1};
 }
 return {items};
}
export function academyToText(items:readonly AcademyItem[]){
 const out:string[]=[];let section='';
 for(const i of items){
  if(i.section!==section){if(out.length)out.push('');out.push('# '+i.section);section=i.section;}
  const tail=(i.positions.length?` [puestos: ${i.positions.join(', ')}]`:'')+(i.audience==='partners'?' [para: partners]':i.audience==='employees'?' [para: empleados]':'');
  out.push(i.kind==='activity'?`- actividad: ${i.activity_id}${tail}`:i.kind==='resource'?`- recurso: ${i.title} | ${i.url}${i.body?' | '+i.body:''}${tail}`:`- nota: ${i.title} | ${i.body}${tail}`);
 }
 return out.join('\n');
}
/** Members see elements for everyone plus the ones for their learning position and member kind. */
export function itemsForMember<T extends {positions:string[];audience?:string|null}>(items:readonly T[],position:string|null,kind:'employee'|'partner'='employee'){
 return items.filter(i=>(!i.audience||i.audience==='all'||(i.audience==='partners')===(kind==='partner'))&&(!i.positions.length||(position!==null&&i.positions.includes(position))));
}
export function groupBySection<T extends {section:string}>(items:readonly T[]){
 const map=new Map<string,T[]>();for(const i of items)map.set(i.section,[...(map.get(i.section)??[]),i]);return [...map.entries()];
}
