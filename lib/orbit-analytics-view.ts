import type {HomeInsights} from './home-insights';
import type {CompetencyKey} from './competency-matrix';

export type DistributionPart={key:string;label:string;value:number};
export type ActivityGroup={key:string;label:string;completed:number;pending:number};
type PersonalRow=HomeInsights['rows'][number];
type CompetencyCell=Pick<PersonalRow['competencies'][number],'name'|'count'|'expected'>&{key:string;level:number|null};
const count=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;

/** Presentation of the existing assignment snapshot. Not a second progress engine. */
export function personalActivityCharts(row:PersonalRow|undefined,available:boolean){
 if(!available||!row||!count(row.total)||!count(row.completed)||row.completed>row.total)return null;
 const pending=row.total-row.completed;
 const parts:DistributionPart[]=[{key:'completed',label:'Completadas',value:row.completed},{key:'pending',label:'Pendientes',value:pending}];
 // Pending is supplied by the canonical reader. If it is inconsistent, do not invent a split.
 if(row.tasks.length!==row.total||row.pending.length!==pending)return {parts,total:row.total,groups:null};
 const pendingKeys=new Set(row.pending.map(task=>task.activity_key)),taskKeys=new Set(row.tasks.map(task=>task.activity_key));
 if(taskKeys.size!==row.total||pendingKeys.size!==pending||[...pendingKeys].some(key=>!taskKeys.has(key)))return {parts,total:row.total,groups:null};
 const groups=new Map<string,ActivityGroup>();
 for(const task of row.tasks){
  const competency=row.competencies.find(c=>c.key===task.competency||c.name===task.competency);
  const key=competency?.key??'unclassified',label=competency?.name??'Sin clasificación canónica';
  const group=groups.get(key)??{key,label,completed:0,pending:0};
  if(pendingKeys.has(task.activity_key))group.pending++;else group.completed++;
  groups.set(key,group);
 }
 return {parts,total:row.total,groups:[...groups.values()]};
}

/** Unknown evidence is a separate category, including when the target is zero. */
export function personalMobility(cells:readonly CompetencyCell[],available:boolean){
 if(!available)return null;
 const targets=cells.filter(c=>typeof c.expected==='number'&&Number.isInteger(c.expected)&&c.expected>=0&&c.expected<=4)
  .map(c=>{const measured=count(c.count)&&c.count>=3&&typeof c.level==='number'&&Number.isInteger(c.level)&&c.level>=0&&c.level<=4;
   return {...c,level:measured?c.level:null,gap:measured?Math.max(0,c.expected!-c.level!):null};});
 return {targets,met:targets.filter(c=>c.gap===0).length,gaps:targets.filter(c=>c.gap!==null&&c.gap>0).length,
  unknown:targets.filter(c=>c.gap===null).length};
}

/** Compare the SAME authorized personal evidence with an editorial destination profile.
 * A destination is not a role assignment, hiring decision, endorsement or certification.
 * Unknown observations stay unknown; no Prisma decisions are promoted to evidence. */
export function destinationMobility(
 cells:readonly CompetencyCell[],
 expected:Readonly<Partial<Record<CompetencyKey,number>>>|null,
 available:boolean
){
 return personalMobility(expected===null?cells:cells.map(c=>({
  ...c,expected:Object.hasOwn(expected,c.key)?(expected[c.key as CompetencyKey]??null):null
 })),available);
}

/** Fixed personal filters only. Corporate segmentation remains in its approved service. */
export function parseOrbitAnalyticsQuery(query:Record<string,string|string[]|undefined>){
 const allowed=['empresa','periodo','competencia','equipo','programa'];
 if(Object.keys(query).some(k=>!allowed.includes(k)||typeof query[k]!=='string'||query[k]!.length>100))throw Error('INVALID_ANALYTICS_QUERY');
 const text=(key:string)=>typeof query[key]==='string'?query[key] as string:'';
 const period=text('periodo')||'all',company=text('empresa'),team=text('equipo'),program=text('programa'),competency=text('competencia');
 if(!['all','30','90'].includes(period))throw Error('INVALID_ANALYTICS_PERIOD');
 const uuid=(value:string)=>!value||/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
 if(!uuid(company)||!uuid(team)||program&&!/^[a-z][a-z0-9_-]{0,63}$/.test(program)||competency&&!/^[a-z][a-z0-9_]{0,63}$/.test(competency))throw Error('INVALID_ANALYTICS_FILTER');
 if(company&&(team||program||competency))throw Error('RESTRICTED_CORPORATE_FILTER');
 return {period,company,team,program,competency};
}

/** RFC 4180 cells with spreadsheet-formula neutralization on user-provided text. */
export function csvCell(value:string|number|null){
 if(value===null)return '';
 if(typeof value==='number')return Number.isFinite(value)?String(value):'';
 const clean=value.replace(/[\u0000-\u001f\u007f]/g,' ');
 const safe=/^\s*[=+@-]/u.test(clean)?"'"+clean:clean;
 return '"'+safe.replace(/"/g,'""')+'"';
}
export function personalAnalyticsRows({readAt,progressAvailable,evidenceAvailable,row}:{readAt:string;progressAvailable:boolean;evidenceAvailable:boolean;row:PersonalRow|undefined},t:(key:string)=>string=(key)=>key){
 const rows:(string|number|null)[][]=[[t('Garciloga · informe personal autorizado')],[t('Fecha de consulta'),readAt],
  [t('Alcance'),t('Mi información personal; no incluye datos de compañeros ni decisiones privadas de Prisma')],
  [t('Indicador'),t('Valor')],[t('Actividades asignadas'),progressAvailable&&row?row.total:null],
  [t('Actividades completadas'),progressAvailable&&row?row.completed:null],[t('Avance porcentual'),progressAvailable&&row?row.percent:null],
  [],[t('Competencia'),t('Nivel con evidencia suficiente /4'),t('Evidencias consideradas'),t('Nivel objetivo /4')]];
 if(evidenceAvailable&&row)for(const c of row.competencies)rows.push([c.name,c.count>=3?c.level:null,c.count,c.expected]);
 rows.push([],[t('Nota'),t('Los valores vacíos no equivalen a cero. La formación y la simulación no constituyen una certificación ni una decisión laboral.')]);
 return rows;
}

/** Spreadsheet and CSV exports share a single explicit personal-data allowlist. */
export function personalAnalyticsCsv(input:Parameters<typeof personalAnalyticsRows>[0],t:(key:string)=>string=(key)=>key){
 const rows=personalAnalyticsRows(input,t);
 return '\ufeff'+rows.map(values=>values.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
