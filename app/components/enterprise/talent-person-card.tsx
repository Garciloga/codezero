'use client';
import LocalizedClient from '../localization/client';
import type {CSSProperties} from 'react';
import type {CommandPerson} from '../../../lib/organization-command';
import {initials,ORGANIZATION_ROLES} from '../../../lib/organization-metrics';

export default function TalentPersonCard({
 person,selected,onSelect,compact=false,
}:{person:CommandPerson;selected:boolean;onSelect:(id:string)=>void;compact?:boolean}){
 const percent=person.percent;
 const current=person.position??ORGANIZATION_ROLES[person.role];
 return <LocalizedClient><button type="button" className={'gx-command-person gx-talent-person'+(compact?' gx-talent-compact':'')}
   aria-pressed={selected} aria-controls="org-command-detail" onClick={()=>onSelect(person.id)}>
  <span className="gx-talent-person-top">
   <span aria-hidden="true" className="gx-talent-avatar">{initials(person.name)}</span>
   <span className="gx-talent-person-identity"><strong translate="no">{person.name}</strong><span translate="no">{current}</span></span>
  </span>
  <span className="gx-talent-person-goal">
   <span className="gx-talent-eyebrow">Objetivo profesional</span>
   <span className="gx-talent-goal-name" translate="no">{person.targetTitle??'Sin objetivo asignado'}</span>
  </span>
  <span className="gx-talent-person-progress">
   <span className="gx-talent-track" role="progressbar" aria-label={'Avance de aprendizaje de '+person.name}
     aria-valuenow={percent??undefined} aria-valuemin={percent===null?undefined:0}
     aria-valuemax={percent===null?undefined:100}
     style={{'--talent-progress':(percent??0)+'%'} as CSSProperties}>
    <span/>
   </span>
   <small>{percent===null?'Sin medición':percent+'%'}</small>
  </span>
  {person.cycle&&<span className="gx-talent-warning">Jerarquía por revisar</span>}
 </button></LocalizedClient>;
}
