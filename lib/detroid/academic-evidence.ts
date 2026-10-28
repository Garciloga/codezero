import type {CompetencyKey} from '../competency-matrix.ts';
import {DETROID_ACADEMIC_ACTIVITY_KEY} from './academic-receipt.ts';

export const DETROID_CASE_ACTIVITY = {
  key:DETROID_ACADEMIC_ACTIVITY_KEY,title:'Detroid · propuesta de renovación con evidencia',
  kind:'deliverable' as const,competencies:['diagnosis','planning','communication'] as CompetencyKey[],
  sourceRubric:['Caso simulado CS → AM. No representa desempeño laboral real.'],
  rubric:[
    'Diagnóstico: distingue hechos, hipótesis y datos faltantes; sustenta la causa de baja adopción.',
    'Planeación: justifica alternativas, capacidad, riesgos, responsables y comprobación del compromiso.',
    'Comunicación: presenta una propuesta clara; no inventa fechas, autoridad ni resultados.',
    '1 · Reconoce; 2 · aplica con guía; 3 · aplica con autonomía comprobada; 4 · transferencia demostrada en el entregable, sin conceder por sí sola nivel sostenido.',
  ],
};
export type AcademicEvidenceInput = {requestId:string;draft:string;assistance:'guided'|'independent'};
export type AcademicEvidenceReceipt = {submissionId:string;attemptId:string;sourceRevision:number;submittedAt:string;reviewState:'pending_human_review'|'reviewed';activityKey:string};
export type AcademicEvidenceStatus = {id:string;revision:number;receipt:AcademicEvidenceReceipt|null};
export function decodeAcademicEvidence(value:unknown):AcademicEvidenceInput|null {
  if(!value||typeof value!=='object'||Array.isArray(value))return null;
  const v=value as Record<string,unknown>;
  if(Object.keys(v).sort().join(',')!=='assistance,draft,requestId'
    ||typeof v.requestId!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v.requestId)
    ||typeof v.draft!=='string'||[...v.draft.trim()].length<120||[...v.draft].length>24000
    ||!['guided','independent'].includes(String(v.assistance)))return null;
  return v as AcademicEvidenceInput;
}
