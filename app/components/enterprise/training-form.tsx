'use client';
import {useEffect,useId,useRef,useState,type FormEvent,type ReactNode} from 'react';
import {sendTrainingForm} from '../../../lib/training-form';
import {useLanguage} from '../localization/provider';

export default function TrainingForm({action,children}:{action:'/api/role-training'|'/api/role-training/review';children:ReactNode}) {
 const {t}=useLanguage();
 const [pending,setPending]=useState(false),[message,setMessage]=useState(''),[saved,setSaved]=useState(false),[uncertain,setUncertain]=useState(false);
 const locked=useRef(false),notice=useRef<HTMLParagraphElement>(null),id=useId();
 useEffect(()=>{if(message)notice.current?.focus();},[message]);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(locked.current)return;
  const body=new FormData(event.currentTarget);
  locked.current=true;setPending(true);setMessage('');
  const result=await sendTrainingForm(action,body);
  if(result.status==='redirect'){window.location.assign(result.location);return;}
  setMessage(result.message);setSaved(result.status==='saved');setUncertain(result.status==='uncertain');setPending(false);locked.current=result.status!=='error';
 }
 return <form action={action} method="post" onSubmit={submit} aria-busy={pending} aria-describedby={message?id:undefined}>
  <fieldset disabled={pending||saved||uncertain} style={{border:0,padding:0,margin:0,minWidth:0}}>{children}</fieldset>
  {pending&&<p role="status">{t('Enviando…')}</p>}
  {message&&<p id={id} ref={notice} role={saved?'status':'alert'} tabIndex={-1}>{t(message)}</p>}
  {uncertain&&<button type="button" className="btn secondary" onClick={()=>window.open(window.location.href,'_blank','noopener,noreferrer')}>{t('Comprobar revisión en otra pestaña')}</button>}
  {saved&&<button type="button" className="btn secondary" onClick={()=>window.location.reload()}>{t('Recargar estado de la revisión')}</button>}
 </form>;
}
