import {impact,methodText,MIN_SAMPLE,type Measure,type Study} from '../impact-study.ts';

export type ImpactReportMeasure=Measure&{source:string;recorded_at:string};
export type ImpactReportStudy=Study&{
 id:string;name:string;baseline_label:string;after_label:string;
 method_notes:string|null;
};
const text=(s:unknown)=>String(s??'');
/** CSV cells are plain data, never formulas. Prevent spreadsheet formula injection. */
export function impactCsvCell(input:unknown){
 const value=text(input).replace(/\r\n?/g,'\n');
 const safe=typeof input==='number'&&Number.isFinite(input)?value:/^[\\s\\u0000-\\u001f]*[=+@-]/.test(value)?"'"+value:value;
 return '"'+safe.replace(/"/g,'""')+'"';
}
const row=(cells:readonly unknown[])=>cells.map(impactCsvCell).join(',');
export function impactEvidenceChecks(values:readonly ImpactReportMeasure[]){
 const sample=(cohort:Measure['cohort'],period:Measure['period'])=>values.find(v=>v.cohort===cohort&&v.period===period);
 const tb=sample('trained','baseline'),ta=sample('trained','after');
 const cb=sample('comparison','baseline'),ca=sample('comparison','after');
 return [
  {key:'baseline',ok:Boolean(tb&&ta),text:'Línea base y periodo posterior disponibles'},
  {key:'sources',ok:Boolean(tb&&ta&&tb.source.trim().length>=5&&ta.source.trim().length>=5),text:'Fuentes registradas para ambos periodos'},
  {key:'samples',ok:Boolean(tb&&ta&&tb.sample_size>=MIN_SAMPLE&&ta.sample_size>=MIN_SAMPLE),text:`Muestras con al menos ${MIN_SAMPLE} casos por periodo`},
  {key:'comparison',ok:Boolean(cb&&ca),text:'Grupo de comparación con ambos periodos'},
  {key:'comparison_samples',ok:Boolean(cb&&ca&&cb.sample_size>=MIN_SAMPLE&&ca.sample_size>=MIN_SAMPLE),text:'Muestra de comparación suficiente'}
 ];
}
/** Export a human-recomputable report with aggregate measurements, no employee-level data. */
export function buildImpactCsv(study:ImpactReportStudy,measures:readonly ImpactReportMeasure[]){
 const result=impact(study,measures);
 const checks=impactEvidenceChecks(measures);
 const output=[
  row(['Garciloga','Reporte agregado de impacto de capacitación']),
  row(['Estudio',study.name]),row(['Métrica',study.metric]),
  row(['Unidad',study.unit]),row(['Dirección favorable',study.better]),
  row(['Periodo base',study.baseline_label]),row(['Periodo posterior',study.after_label]),
  row(['Costo de formación',study.training_cost??'']),
  row(['Valor por unidad',study.value_per_unit??'']),row(['Moneda',study.currency]),
  row(['Notas de método',study.method_notes??'']),
  '',
  row(['Cohorte','Periodo','Promedio','Casos','Fuente','Registrado el'])
 ];
 for(const m of measures)output.push(row([m.cohort,m.period,m.mean,m.sample_size,m.source,m.recorded_at]));
 output.push('',row(['Comprobación de integridad','Resultado']));
 for(const c of checks)output.push(row([c.text,c.ok?'verificado':'pendiente']));
 output.push('',row(['Método de cálculo',methodText(study,result)]));
 if(result.ready){
  output.push(row(['Método',result.method]),row(['Mejora',result.improvement]),
   row(['Porcentaje de cambio',result.percent??'']),
   row(['Beneficio estimado',result.benefit??'']),
   row(['ROI estimado (%)',result.roi??'']));
 }
 for(const caveat of result.caveats)output.push(row(['Advertencia metodológica',caveat]));
 output.push(row(['Aviso','El reporte no prueba causalidad ni certifica resultados individuales.']));
 return '\ufeff'+output.join('\r\n')+'\r\n';
}
