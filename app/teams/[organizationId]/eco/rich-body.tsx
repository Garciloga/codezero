import {parseRich,type Inline} from '../../../../lib/eco/rich-text';
const I=({c}:{c:Inline[]})=><>{c.map((x,i)=>x.t==='b'?<strong key={i}>{x.v}</strong>:x.t==='i'?<em key={i}>{x.v}</em>:x.t==='a'?<a key={i} href={x.href} target="_blank" rel="noopener noreferrer nofollow">{x.v}</a>:<span key={i}>{x.v}</span>)}</>;
/** Pinta el formato enriquecido como elementos React; las imágenes salen del endpoint autorizado. */
export default function RichBody({text,org}:{text:string;org?:string}){
 return <div className="eco-body">{parseRich(text).map((b,i)=>{
  switch(b.t){
   case 'h2':return <h2 key={i}><I c={b.c}/></h2>;
   case 'h3':return <h3 key={i}><I c={b.c}/></h3>;
   case 'quote':return <blockquote key={i}><I c={b.c}/></blockquote>;
   case 'ul':return <ul key={i}>{b.items.map((x,j)=><li key={j}><I c={x}/></li>)}</ul>;
   case 'ol':return <ol key={i}>{b.items.map((x,j)=><li key={j}><I c={x}/></li>)}</ol>;
   case 'img':return org?<figure key={i}><img src={`/api/teams/eco/assets?organization_id=${org}&asset_id=${b.asset}`} alt={b.alt} loading="lazy"/>{b.alt&&<figcaption>{b.alt}</figcaption>}</figure>:null;
   default:return <p key={i}><I c={b.c}/></p>;
  }})}</div>;
}
