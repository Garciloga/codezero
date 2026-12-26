'use client';
import LocalizedClient from "../localization/client";
import {useState, type FormEvent} from 'react';
import {CONSENT_VERSION, SERVICES, type Locale, type Service} from '../../../lib/talent/commercial/policy';
import {SERVICE_NAMES, type CommercialCopy} from '../../../lib/talent/commercial/copy';
import styles from './site.module.css';
import { Button, Checkbox, Select, TextField } from "../../ui";

export default function LeadForm({copy:c,locale,token,service='search',role='',intent='quote'}:{
  copy:CommercialCopy;locale:Locale;token:string;service?:Service;role?:string;intent?:'vacancy'|'quote';
}) {
  const [pending,setPending]=useState(false),[code,setCode]=useState(''),[kind,setKind]=useState(intent);
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();if(pending||code==='saved')return;
    const form=event.currentTarget;setPending(true);setCode('');
    try {
      const data=new FormData(form);
      const response=await fetch('/api/talent/commercial/leads',{method:'POST',body:data,headers:{Accept:'application/json'}});
      const result=await response.json();
      setCode(response.status===201&&result.code==='saved'?'saved':['invalid','expired','rate'].includes(result.code)?result.code:'unavailable');
      if(response.status===201&&result.code==='saved')form.reset();
    }catch{setCode('unavailable');}finally{setPending(false);}
  }
  const status=code==='saved'?c.saved:code==='expired'?c.expired:code==='rate'?c.rate:code==='invalid'?c.invalid:code?c.unavailable:'';
  return <LocalizedClient><section id="request" className={styles.panel} aria-labelledby="talent-intake">
    <h2 id="talent-intake">{c.contact}</h2><p>{c.invalid}</p>
    {!token ? <p role="status">{c.configured}</p> : <form onSubmit={submit} action="/api/talent/commercial/leads" method="post" aria-busy={pending}>
      <input type="hidden" name="locale" value={locale}/><input type="hidden" name="token" value={token}/><input type="hidden" name="consentVersion" value={CONSENT_VERSION}/>
      <div hidden aria-hidden="true"><TextField label="Website" name="website" /></div>
      <div className={styles.formGrid}>
        <Select label={c.intent} name="intent" value={String(kind)} onChange={e=>setKind(e as 'vacancy'|'quote')} options={[{ id: String("quote"), label: c.quote }, { id: String("vacancy"), label: c.vacancy }]} />
        <Select label={c.service} name="service" defaultValue={service} options={[...SERVICES.map((s,i) => ({ id: String(s), label: String(SERVICE_NAMES[i]) }))]} />
        <TextField label={c.company} name="company" maxLength={160} minLength={2} isRequired />
        <TextField label={c.name} name="name" maxLength={120} minLength={2} isRequired />
        <TextField label={c.email} name="email" maxLength={200} isRequired type="email" />
        <TextField label={c.role} name="role" maxLength={80} minLength={kind==='vacancy'?2:undefined} defaultValue={role} isRequired />
      </div>
      <a className={styles.textLink} href={`/talent/privacy?lang=${locale}`}>{c.privacy}</a>
      <Checkbox className={styles.check} name="consent" value="yes" isRequired>{c.consent}</Checkbox>
      <Checkbox className={styles.check} name="marketing" value="yes">{c.marketing}</Checkbox>
      <Button variant="secondary" type="submit" disabled={pending||code==='saved'}>{pending?c.sending:c.submit}</Button>
      <p role="status" aria-live="polite">{status}</p>
    </form>}
  </section></LocalizedClient>;
}
