'use client';
import Link from 'next/link';
import {useRef,useState} from 'react';
import type {NaraReply} from '../../../lib/nara-career/router';
import type {NaraCareerCopy} from '../../../lib/localization/nara-career';
import styles from '../../detroid/conversaciones/page.module.css';

type Turn={id:number;from:'you'|'nara';text:string;links?:NaraReply['links']};
const fill=(s:string,v:(string|number)[])=>s.replace(/\{(\d+)\}/g,(_,i)=>String(v[Number(i)]??''));
export default function NaraCareerChat({copy:t,locale}:{copy:NaraCareerCopy;locale:string}){
 const [turns,setTurns]=useState<Turn[]>([{id:0,from:'nara',text:t.answers.greeting}]);
 const [text,setText]=useState(''),[busy,setBusy]=useState(false);
 // Form and suggestion events may arrive before React commits busy=true.
 const requestInFlight=useRef(false);
 async function ask(message:string){
  const m=message.trim().slice(0,500);if(!m||requestInFlight.current)return;
  requestInFlight.current=true;
  setTurns(x=>[...x,{id:x.length,from:'you',text:m}]);setText('');setBusy(true);
  try{const r=await fetch('/api/nara/desarrollo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:m,locale})});
   if(!r.ok)throw Error();const reply=await r.json() as NaraReply;
   const template=(t.answers as Record<string,string>)[reply.key]??t.answers.unknown;
   setTurns(x=>[...x,{id:x.length,from:'nara',text:fill(template,reply.values),links:reply.links}]);
  }catch{setTurns(x=>[...x,{id:x.length,from:'nara',text:t.error}]);}finally{requestInFlight.current=false;setBusy(false);}
 }
 return <section className={styles.chat} aria-live="polite">
  {turns.map(turn=><div key={turn.id} className={styles.exchange}>
   <p className={turn.from==='you'?styles.me:styles.them}><b>{turn.from==='you'?t.you:t.nara}</b>{turn.text}</p>
   {turn.links&&turn.links.length>0&&<p className={styles.effect}>{turn.links.map(l=><Link key={l.href} prefetch={false} href={l.href} style={{marginInline:6}}>{t.links[l.label]}</Link>)}</p>}
  </div>)}
  <div className={styles.cards}>{t.suggestions.map(s=><button key={s} type="button" className={styles.option} onClick={()=>ask(s)} disabled={busy}>{s}</button>)}</div>
  <form className={styles.replyForm} onSubmit={e=>{e.preventDefault();ask(text);}}>
   <label>{t.placeholder}<textarea value={text} onChange={e=>setText(e.target.value)} maxLength={500} rows={2}/></label>
   <button className="btn" type="submit" disabled={busy||!text.trim()}>{busy?t.sending:t.send}</button>
  </form>
 </section>;
}
