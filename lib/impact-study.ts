/**
 * Bloque 3 · B3.8 · Impacto y retorno de la formación. Cálculo puro y explicable a partir de valores
 * agregados capturados por la empresa. Con grupo de comparación usa diferencia en diferencias; sin él,
 * solo antes y después. Muestra siempre sus límites: no prueba causalidad por sí solo.
 */
export type Measure={cohort:'trained'|'comparison';period:'baseline'|'after';mean:number;sample_size:number};
export type Study={metric:string;unit:string;better:'higher'|'lower';training_cost:number|null;value_per_unit:number|null;currency:string};
export const MIN_SAMPLE=10;

const pick=(m:readonly Measure[],c:Measure['cohort'],p:Measure['period'])=>m.find(x=>x.cohort===c&&x.period===p)??null;
const round=(v:number,d=2)=>Math.round(v*10**d)/10**d;

export function impact(study:Study,measures:readonly Measure[]){
 const tb=pick(measures,'trained','baseline'),ta=pick(measures,'trained','after'),cb=pick(measures,'comparison','baseline'),ca=pick(measures,'comparison','after');
 const caveats:string[]=[];
 if(!tb||!ta)return {ready:false as const,caveats:['Faltan la línea base o el valor posterior del grupo formado.']};
 const change=ta.mean-tb.mean;
 const comparison=cb&&ca?ca.mean-cb.mean:null;
 const effect=comparison===null?change:change-comparison; // positive = metric went up more in trained group
 const improvement=study.better==='higher'?effect:-effect; // positive = better
 const pct=tb.mean!==0?round(improvement/Math.abs(tb.mean)*100,1):null;
 if(comparison===null)caveats.push('Sin grupo de comparación: el cambio puede deberse a otros factores (temporada, procesos, contrataciones).');
 if([tb,ta,cb,ca].some(m=>m&&m.sample_size<MIN_SAMPLE))caveats.push(`Alguna muestra tiene menos de ${MIN_SAMPLE} casos: el resultado es poco estable.`);
 caveats.push('Correlación no es causalidad: confirma el resultado con la persona responsable del proceso antes de decidir.');
 // Units improved per measured case in the trained group, valued by the company's own figure.
 const benefit=study.value_per_unit!==null?round(improvement*study.value_per_unit*ta.sample_size):null;
 const roi=benefit!==null&&study.training_cost!==null&&study.training_cost>0?round((benefit-study.training_cost)/study.training_cost*100,1):null;
 if(benefit===null||study.training_cost===null)caveats.push('El retorno se calcula solo con costo de la formación y valor por unidad capturados.');
 return {ready:true as const,method:comparison===null?'before_after' as const:'difference_in_differences' as const,change:round(change,4),comparison:comparison===null?null:round(comparison,4),
  improvement:round(improvement,4),percent:pct,benefit,roi,caveats};
}

/** Plain-language method description, generated from the inputs so anyone can recompute it. */
export function methodText(study:Study,r:ReturnType<typeof impact>){
 if(!r.ready)return 'Captura la línea base y el valor posterior del grupo formado para calcular el impacto.';
 const base=r.method==='difference_in_differences'
  ?`Diferencia en diferencias: (posterior − base del grupo formado) − (posterior − base del grupo de comparación) = ${r.change} − ${r.comparison} = ${round(r.change-(r.comparison??0),4)} ${study.unit}.`
  :`Antes y después del grupo formado: posterior − base = ${r.change} ${study.unit}.`;
 const dir=study.better==='higher'?'Mayor es mejor.':'Menor es mejor, así que se invierte el signo.';
 const money=r.benefit!==null?` Beneficio = mejora × valor por unidad × casos medidos = ${r.benefit} ${study.currency}.`+(r.roi!==null?` Retorno = (beneficio − costo) ÷ costo = ${r.roi}%.`:''):'';
 return `${base} ${dir} Mejora: ${r.improvement} ${study.unit}.${money}`;
}

export function parseStudyForm(f:Record<string,unknown>){
 const s=(k:string)=>String(f[k]??'').trim(),num=(k:string)=>{const v=s(k);if(!v)return '';const n=Number(v);return Number.isFinite(n)&&n>=0&&n<1e12?String(n):null;};
 const d={name:s('name'),metric:s('metric'),unit:s('unit'),better:s('better'),training_plan_id:s('training_plan_id'),baseline_label:s('baseline_label'),after_label:s('after_label'),
  training_cost:num('training_cost'),value_per_unit:num('value_per_unit'),currency:s('currency').toUpperCase()||'MXN',method_notes:s('method_notes')};
 if(d.name.length<3||d.name.length>120||d.metric.length<3||d.metric.length>120||!d.unit||d.unit.length>30||!['higher','lower'].includes(d.better))return null;
 if(d.baseline_label.length<3||d.baseline_label.length>80||d.after_label.length<3||d.after_label.length>80||d.training_cost===null||d.value_per_unit===null)return null;
 if(!/^[A-Z]{3}$/.test(d.currency)||d.method_notes.length>3000)return null;
 if(d.training_plan_id&&!/^[0-9a-f-]{36}$/i.test(d.training_plan_id))return null;
 return d;
}
