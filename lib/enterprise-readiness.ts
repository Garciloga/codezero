import {ROLE_SKILLS, prioritySkillKeys} from './role-skills';

/** Bloque 3 / EMP-04: mide práctica; nunca desempeño, certificación ni aptitud laboral.
 * La capa de datos debe entregar solo registros visibles dentro de UNA compañía.
 */
export type TrainingCoverageStatus = 'no_profile' | 'no_practice' | 'learning_gaps' | 'human_review_pending';
export type TrainingCoverage = {
  position: string | null;
  status: TrainingCoverageStatus;
  covered: number;
  total: number;
  coveragePercent: number | null;
  completedSkills: string[];
  missingSkills: {key:string; title:string}[];
  requiresHumanReview: boolean;
};
const titleBySkill = new Map(ROLE_SKILLS.map(item => [item.lab.key, item.lab.tool]));

export function trainingCoverage(position: string | null, masteredSkillKeys: readonly string[]): TrainingCoverage {
  const priorities = [...new Set(prioritySkillKeys(position))];
  const mastered = new Set(masteredSkillKeys);
  const completedSkills = priorities.filter(key => mastered.has(key));
  const missingSkills = priorities.filter(key => !mastered.has(key)).map(key => ({
    key, title: titleBySkill.get(key) ?? key,
  }));
  const total = priorities.length, covered = completedSkills.length;
  const status: TrainingCoverageStatus = !total ? 'no_profile'
    : !covered ? 'no_practice'
    : covered < total ? 'learning_gaps'
    : 'human_review_pending';
  return {
    position, status, covered, total,
    coveragePercent: total ? Math.round((100 * covered) / total) : null,
    completedSkills, missingSkills,
    requiresHumanReview: total > 0 && covered === total,
  };
}

export const TRAINING_COVERAGE_COPY: Record<TrainingCoverageStatus, string> = {
  no_profile: 'Sin puesto de aprendizaje o sin prioridades configuradas',
  no_practice: 'Sin habilidades prioritarias dominadas todavía',
  learning_gaps: 'Continúa la práctica de habilidades prioritarias',
  human_review_pending: 'Práctica cubierta; revisión humana pendiente',
};
