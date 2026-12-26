/** Lote 3 · centro de mando del fundador. Contrato por métrica: definición, fuentes, frescura y semántica de «sin datos». */
export type Unit='mxn_cents'|'count'|'percent';
export type MetricDef={id:string;group:'finance'|'customers'|'learning'|'support'|'operations';label:string;unit:Unit;definition:string;sources:string[];freshHours:number|null;href:string;lowerIsBetter?:boolean};
export const METRICS:MetricDef[]=[
 {id:'revenue_mtd',group:'finance',label:'Ingresos del mes',unit:'mxn_cents',definition:'Suma de ingresos confirmados (neto sin IVA) del libro, mes calendario en curso, hora de México.',sources:['public.finance_entries'],freshHours:null,href:'/internal/finance'},
 {id:'expenses_mtd',group:'finance',label:'Egresos del mes',unit:'mxn_cents',definition:'Suma de egresos confirmados (neto sin IVA) del libro en el mes en curso.',sources:['public.finance_entries'],freshHours:null,href:'/internal/finance',lowerIsBetter:true},
 {id:'margin_mtd',group:'finance',label:'Margen del mes',unit:'mxn_cents',definition:'Ingresos del mes menos egresos del mes. Indicativo: no es utilidad fiscal.',sources:['public.finance_entries'],freshHours:null,href:'/internal/finance'},
 {id:'commitments_monthly',group:'finance',label:'Compromisos mensuales',unit:'mxn_cents',definition:'Equivalente mensual de servicios activos de FinOps; USD convertido con el tipo de cambio registrado. Excluye pagos únicos y por consumo.',sources:['public.finops_contracts'],freshHours:null,href:'/internal/finance/finops',lowerIsBetter:true},
 {id:'payables_open',group:'finance',label:'Cuentas por pagar abiertas',unit:'mxn_cents',definition:'Saldo pendiente (total − pagado) de obligaciones abiertas por pagar.',sources:['public.finance_obligations'],freshHours:null,href:'/internal/finance/planning',lowerIsBetter:true},
 {id:'receivables_open',group:'finance',label:'Cuentas por cobrar abiertas',unit:'mxn_cents',definition:'Saldo pendiente de obligaciones abiertas por cobrar.',sources:['public.finance_obligations'],freshHours:null,href:'/internal/finance/planning'},
 {id:'stripe_net_30d',group:'finance',label:'Stripe neto 30 días (MXN)',unit:'mxn_cents',definition:'Movimientos de saldo Stripe en MXN de los últimos 30 días, sin payouts: cobros + reembolsos + disputas − comisiones.',sources:['public.finance_stripe_balance_transactions','public.finance_stripe_sync_runs'],freshHours:30,href:'/internal/finance/stripe'},
 {id:'stripe_fees_30d',group:'finance',label:'Comisiones Stripe 30 días',unit:'mxn_cents',definition:'Comisiones cobradas por Stripe en MXN en los últimos 30 días.',sources:['public.finance_stripe_balance_transactions'],freshHours:30,href:'/internal/finance/stripe',lowerIsBetter:true},
 {id:'finance_alerts_open',group:'finance',label:'Alertas de Finanzas abiertas',unit:'count',definition:'Alertas pendientes, enviadas o en reintento que nadie ha marcado como atendidas.',sources:['public.finance_alerts'],freshHours:30,href:'/internal/finance/alerts',lowerIsBetter:true},
 {id:'users_active',group:'customers',label:'Cuentas activas',unit:'count',definition:'Perfiles con estado activo y sin baja.',sources:['public.profiles'],freshHours:null,href:'/admin'},
 {id:'users_new_30d',group:'customers',label:'Cuentas nuevas 30 días',unit:'count',definition:'Perfiles activos creados en los últimos 30 días.',sources:['public.profiles'],freshHours:null,href:'/admin'},
 {id:'paid_accounts',group:'customers',label:'Cuentas de pago',unit:'count',definition:'Perfiles activos con plan distinto de free y facturación active o trialing según Stripe.',sources:['public.profiles'],freshHours:null,href:'/admin'},
 {id:'companies_active',group:'customers',label:'Compañías activas',unit:'count',definition:'Organizaciones activas.',sources:['public.organizations'],freshHours:null,href:'/admin/clients'},
 {id:'members_active',group:'customers',label:'Miembros de compañía activos',unit:'count',definition:'Membresías activas en cualquier compañía. Una persona en dos compañías cuenta dos veces.',sources:['public.organization_memberships'],freshHours:null,href:'/admin/clients'},
 {id:'dau_yesterday',group:'learning',label:'Usuarios activos ayer',unit:'count',definition:'Usuarios distintos con visitas o clics en el último día UTC completo.',sources:['public.platform_usage_daily'],freshHours:48,href:'/admin'},
 {id:'wau',group:'learning',label:'Usuarios activos 7 días',unit:'count',definition:'Usuarios distintos con actividad en los últimos 7 días UTC completos.',sources:['public.platform_usage_daily'],freshHours:48,href:'/admin'},
 {id:'lessons_completed_30d',group:'learning',label:'Lecciones completadas 30 días',unit:'count',definition:'Registros de lección con fecha de finalización en los últimos 30 días.',sources:['public.lesson_progress'],freshHours:null,href:'/admin'},
 {id:'credentials_30d',group:'learning',label:'Certificados y diplomas 30 días',unit:'count',definition:'Certificados emitidos más diplomas de bloque emitidos en los últimos 30 días.',sources:['public.certificates','public.issued_block_diplomas'],freshHours:null,href:'/admin'},
 {id:'lab_attempts_30d',group:'learning',label:'Intentos de laboratorio 30 días',unit:'count',definition:'Intentos de laboratorio calificados en servidor en los últimos 30 días. Práctica, no evidencia de competencia.',sources:['public.activity_attempts'],freshHours:null,href:'/admin'},
 {id:'lab_mastery_30d',group:'learning',label:'Dominio en laboratorios 30 días',unit:'percent',definition:'Intentos con todas las respuestas correctas entre intentos de los últimos 30 días.',sources:['public.activity_attempts'],freshHours:null,href:'/admin'},
 {id:'onboarding_confirmed_30d',group:'learning',label:'Hitos de onboarding confirmados 30 días',unit:'count',definition:'Hitos manuales de onboarding confirmados por quien gestiona a la persona en los últimos 30 días, sin contar los retirados.',sources:['public.onboarding_milestone_confirmations'],freshHours:null,href:'/admin'},
 {id:'tickets_open',group:'support',label:'Tickets abiertos',unit:'count',definition:'Tickets sin fecha de resolución ni de cierre.',sources:['public.support_tickets'],freshHours:null,href:'/admin/operations',lowerIsBetter:true},
 {id:'tickets_new_7d',group:'support',label:'Tickets nuevos 7 días',unit:'count',definition:'Tickets creados en los últimos 7 días.',sources:['public.support_tickets'],freshHours:null,href:'/admin/operations',lowerIsBetter:true},
 {id:'jobs_dead',group:'operations',label:'Trabajos sin completar',unit:'count',definition:'Trabajos en la cola de fallidos esperando revisión.',sources:['public.ops_jobs'],freshHours:1,href:'/internal/operations',lowerIsBetter:true},
 {id:'job_failure_rate_7d',group:'operations',label:'Fallo de trabajos 7 días',unit:'percent',definition:'Intentos fallidos entre intentos totales de los últimos 7 días.',sources:['public.ops_job_attempts'],freshHours:1,href:'/internal/operations',lowerIsBetter:true},
 {id:'email_delivery_7d',group:'operations',label:'Correos entregados 7 días',unit:'percent',definition:'Correos con evento «entregado» entre correos enviados en los últimos 7 días. Rebotes y quejas cuentan como no entregados.',sources:['public.notification_outbox','public.notification_delivery_events'],freshHours:null,href:'/internal/operations'},
 {id:'bi_refresh_age',group:'operations',label:'Horas desde el último BI',unit:'count',definition:'Horas desde la última actualización diaria correcta del BI por compañía.',sources:['public.bi_refresh_runs'],freshHours:30,href:'/internal/operations',lowerIsBetter:true},
];
export type MetricValue={id:string;value:number|null;asOf:string|null;partial?:boolean;note?:string};
export type Freshness='fresh'|'stale'|'no_data'|'not_applicable';
export function freshness(def:MetricDef,v:MetricValue,now:Date):Freshness{
 if(v.value===null)return 'no_data';
 if(def.freshHours===null)return 'not_applicable';
 if(!v.asOf)return 'stale';
 return (now.getTime()-Date.parse(v.asOf))/3600000<=def.freshHours?'fresh':'stale';
}
/** Integer helpers: sums stay in cents and never mix currencies. */
export const toCents=(n:number|string)=>Math.round(Number(n)*100);
export function monthBounds(now:Date,tz='America/Mexico_City'){
 const ym=new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit'}).format(now).slice(0,7);
 const [y,m]=ym.split('-').map(Number);return {start:`${ym}-01`,end:new Date(Date.UTC(y,m,1)).toISOString().slice(0,10),ym};
}
export function lastMonths(now:Date,n:number,tz='America/Mexico_City'){
 const {ym}=monthBounds(now,tz);const [y,m]=ym.split('-').map(Number);
 return Array.from({length:n},(_,i)=>{const d=new Date(Date.UTC(y,m-1-(n-1-i),1));return d.toISOString().slice(0,7);});
}
export function ledgerByMonth(entries:{operation_date:string;kind:'income'|'expense';amount_net:number|string;status?:string}[],months:string[]){
 const rows=months.map(month=>({month,income:0,expense:0}));const idx=new Map(months.map((m,i)=>[m,i]));
 for(const e of entries){if(e.status==='void')continue;const i=idx.get(e.operation_date.slice(0,7));if(i===undefined)continue;rows[i][e.kind]+=toCents(e.amount_net);}
 return rows;
}
export function stripeTotals(rows:{type:string;reporting_category:string;amount:number;fee:number;net:number;currency:string}[]){
 let net=0,fees=0,count=0;
 for(const r of rows){if(r.currency!=='mxn')continue;if(r.type==='payout'||r.reporting_category==='payout'||r.reporting_category==='payout_reversal')continue;net+=r.net;fees+=r.fee;count++;}
 return {net,fees,count};
}
export const rate=(num:number,den:number)=>den>0?Math.round(num*1000/den)/10:null;
export function formatMetric(def:MetricDef,v:number|null){
 if(v===null)return 'Sin datos';
 if(def.unit==='mxn_cents')return new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:0}).format(v/100);
 if(def.unit==='percent')return `${v.toLocaleString('es-MX',{maximumFractionDigits:1})} %`;
 return v.toLocaleString('es-MX');
}
