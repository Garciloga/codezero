'use client';
import {buttonClass} from '../../../../ui';
import styles from '../crm-settings.module.css';
import {useState} from 'react';
import {
 defaultHarkatMailLanguage,harkatCountryOptions,
 HARKAT_MAIL_LANGUAGES,HARKAT_MAIL_LANGUAGE_NAMES,
 type HarkatMailLanguage
} from '../../../../../lib/harkat/communications-geography';
import { Button } from "../../../../ui";

const countries=harkatCountryOptions();
export default function HarkatGeoEditor({
 accountId,countryCode,locale,compact=false
}:{
 accountId:string;countryCode?:string|null;locale?:HarkatMailLanguage|null;compact?:boolean
}){
 const [country,setCountry]=useState(countryCode??'');
 const [language,setLanguage]=useState<HarkatMailLanguage>(locale??'en');
 return <form action="/api/admin/crm/comunicaciones/idiomas" method="post" className={styles.inlineEditor}>
  <input type="hidden" name="account_id" value={accountId}/>
  <label className="crm-muted" style={{minWidth:compact?155:185}}>
   País
   <select name="country_code" value={country} required onChange={e=>{
    const next=e.target.value;setCountry(next);
    if(next)setLanguage(defaultHarkatMailLanguage(next));
   }}>
    <option value="">Sin identificar</option>
    {countries.map(c=><option key={c.code} value={c.code}>{c.name}</option>)}
   </select>
  </label>
  <label className="crm-muted" style={{minWidth:140}}>
   Idioma del correo
   <select name="locale" value={language} onChange={e=>setLanguage(e.target.value as HarkatMailLanguage)}>
    {HARKAT_MAIL_LANGUAGES.map(x=><option key={x} value={x}>{HARKAT_MAIL_LANGUAGE_NAMES[x]}</option>)}
   </select>
  </label>
  <Button variant="secondary" type="submit" disabled={!country}>Guardar</Button>
 </form>;
}
