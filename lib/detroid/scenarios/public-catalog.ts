/**
 * Safe outline for mobile/web. No imports: not even campaign.ts, which includes
 * the preexisting sandbox scenario payload. This mirrors DETROID_STAGES and
 * is checked against campaign.ts by batch-10 tests to prevent drift.
 *
 * A listed chapter never grants access; auth and feature gating are separate.
 */
export type DetroidPublicChapter = Readonly<{
  chapterNumber: number;
  stageId: string;
  stageTitle: string;
  title: string;
  locale: 'es';
  availability: 'sandbox' | 'released' | 'unreleased';
}>;

const STAGE_OUTLINE = [
  {id:'understand',title:'Comprender',chapters:['Objetivos y actores','Preguntar antes de actuar','Contrastar información']},
  {id:'diagnose',title:'Diagnosticar',chapters:['Síntomas y causas','Hipótesis alternativas','Comprobar el diagnóstico']},
  {id:'prioritize',title:'Priorizar',chapters:['Impacto y urgencia','Capacidad y compromisos','Plan defendible']},
  {id:'execute',title:'Ejecutar',chapters:['Preparar la solución','Entregar con calidad','Verificar resultados']},
  {id:'coordinate',title:'Coordinar',chapters:['Dependencias','Negociar alcance','Comunicar acuerdos']},
  {id:'consequences',title:'Afrontar consecuencias',chapters:['Identificar impactos','Recuperar la situación','Cambiar el proceso']},
  {id:'explore',title:'Explorar puestos',chapters:['Intereses y evidencia','Caso puente','Revisar la exploración']},
  {id:'demonstrate',title:'Integrar y demostrar',chapters:['Proyecto integrador','Caso nuevo','Plan de desarrollo']},
] as const;

/** No scenario IDs, versions, nodes, choices, metrics or editor-only secrets. */
export const DETROID_PUBLIC_CHAPTER_CATALOG: readonly DetroidPublicChapter[] =
  Object.freeze(STAGE_OUTLINE.flatMap((stage, stageIndex) =>
    stage.chapters.map((title, chapterIndex) => {
      const chapterNumber = stageIndex * 3 + chapterIndex + 1;
      return Object.freeze({
        chapterNumber,
        stageId: stage.id,
        stageTitle: stage.title,
        title,
        locale: 'es' as const,
        availability: chapterNumber === 1 ? 'sandbox' as const : 'released' as const,
      });
    }),
  ));
