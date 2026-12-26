/** Owner-facing Customer Success follow-up suggestions from verified Harkat signals.
 * Pure policy only: no AI send, contacts, ticket mutation, payments, or task creation.
 * Unknown signals never become claims of customer dissatisfaction or nonpayment. */
import type {AdoptionResult} from './crm-customer-adoption';
import type {CustomerCommercialSummary} from './crm-customer-commercial';
import type {SupportHealth} from './crm-customer-support';
import type {CustomerPulseResult} from './crm-customer-pulse';

export type CustomerSuccessPriority='critical'|'high'|'medium'|'info';
export type CustomerSuccessSuggestion={
 key:string;priority:CustomerSuccessPriority;title:string;reason:string;
};
export function customerSuccessPriorities(input:{
 adoption:AdoptionResult;
 support:SupportHealth;
 commercial:CustomerCommercialSummary|null;
 pulse?:CustomerPulseResult|null;
 onboarding:{established:number;completed:number;partial:boolean};
}):CustomerSuccessSuggestion[]{
 const out:CustomerSuccessSuggestion[]=[];
 const add=(key:string,priority:CustomerSuccessPriority,title:string,reason:string)=>
  out.push({key,priority,title,reason});
 if(input.support.status==='red')
  add('support_critical','critical','Revisar incidencias críticas',
   'Hay tickets urgentes o varios de alta prioridad vinculados y pendientes.');
 if(input.commercial?.contractHealth==='expired')
  add('contract_expired','critical','Revisar contrato vencido',
   'La vigencia interna registrada ya terminó; no se presupone renovación ni impago.');
 if((input.commercial?.overallocatedSeats??0)>0)
  add('seats_overallocated','high','Reconciliar licencias asignadas',
   'Se registran más membresías asignadas que seats del contrato interno.');
 if(input.commercial?.contractHealth==='due_soon')
  add('renewal_due','high','Preparar revisión de renovación',
   'El contrato interno termina dentro de 30 días; confirmar condiciones y decisión del cliente.');
 if(input.adoption.status==='red')
  add('adoption_critical','high','Revisar barreras de adopción',
   'La actividad verificada de los módulos instrumentados es baja; hablar con el champion.');
 if(input.support.status==='yellow')
  add('support_followup','medium','Dar seguimiento a soporte',
   'Hay tickets vinculados abiertos o reaperturas que merecen atención.');
 if(input.adoption.status==='yellow')
  add('adoption_followup','medium','Acompañar el uso del producto',
   'La adopción parcial observada recomienda verificar barreras y objetivos con el cliente.');
 if(input.pulse?.status==='reportable'&&input.pulse.csatAverage!==null&&input.pulse.csatAverage<3)
  add('customer_feedback_csat','high','Revisar experiencia del cliente',
   'El CSAT agregado de respuestas voluntarias está por debajo de 3/5; revisar objetivos sin identificar personas.');
 else if(input.pulse?.status==='reportable'&&input.pulse.npsScore!==null&&input.pulse.npsScore<0)
  add('customer_feedback_nps','medium','Revisar recomendación de los clientes',
   'El NPS agregado voluntario es negativo; validar posibles mejoras sin atribuir respuestas individuales.');
 if(!input.onboarding.partial&&input.onboarding.established===0)
  add('onboarding_create','info','Preparar onboarding 7/30/60/90',
   'Todavía no hay un plan de seguimiento por hitos registrado para esta cuenta.');
 else if(!input.onboarding.partial&&input.onboarding.completed<input.onboarding.established)
  add('onboarding_progress','medium','Completar hitos de onboarding',
   'Hay seguimientos de onboarding registrados que todavía no están marcados como completados.');
 const weights:Record<CustomerSuccessPriority,number>={critical:0,high:1,medium:2,info:3};
 return out.sort((a,b)=>weights[a.priority]-weights[b.priority]||a.key.localeCompare(b.key)).slice(0,6);
}
