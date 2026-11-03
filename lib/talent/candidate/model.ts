import type { ApplicationStage } from "../core/types.ts";
export const INTERVIEW_KINDS: Record<string, string> = {
  screening: "Inicial",
  technical: "Técnica",
  cultural: "Equipo y cultura",
  client: "Con la empresa",
  final: "Final",
};
export const INTERVIEW_STATUS: Record<string, string> = {
  scheduled: "Programada",
  completed: "Completada",
  cancelled: "Cancelada",
  no_show: "No realizada",
};
export const DOCUMENT_KINDS: Record<string, string> = {
  cv: "CV",
  certificate: "Certificado",
  portfolio: "Portafolio",
  work_sample: "Caso práctico",
};
export const PRIVACY_KINDS: Record<string, string> = {
  access: "Acceso",
  rectification: "Rectificación",
  erasure: "Supresión",
};
export const PRIVACY_STATUS: Record<string, string> = {
  pending: "Pendiente",
  processing: "En revisión",
  completed: "Atendida",
};
export const CANDIDATE_BUCKET = "talent-candidate-private";
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const CONNECTIONS = {
  academy: { label: "Academia", href: "/programas" },
  passport: { label: "Pasaporte Profesional", href: "/pasaporte" },
  decisions: { label: "Árbol de decisiones", href: "/decisions" },
} as const;
export type PreferenceScope = keyof typeof CONNECTIONS | "communications";
export type Experience = {
  role: string;
  company: string;
  period: string;
  summary: string;
};
export type CandidateProfile = {
  candidate_id: string;
  full_name: string;
  headline: string;
  skills: string[];
  experience: Experience[];
};
export type Vacancy = {
  vacancy_id: string;
  title: string;
  description: string;
  location: string;
  modality: string | null;
  required_skills: string[];
};
export type Application = {
  id: string;
  version: number;
  vacancy_id: string;
  stage: ApplicationStage;
  created_at: string;
  updated_at: string;
};
export type CandidateDocument = {
  id: string;
  name: string;
  kind: string;
  created_at: string;
};
export type CandidateTask = {
  id: string;
  application_id: string;
  title: string;
  instructions: string;
  due_at: string | null;
  closed: boolean;
};
export type PortalData = {
  offersEnabled?: boolean;
  developmentEnabled?: boolean;
  profile: CandidateProfile | null;
  vacancies: Vacancy[];
  applications: Application[];
  interviews: {
    id: string;
    application_id: string;
    kind: string;
    scheduled_at: string;
    duration_minutes: number;
    status: string;
  }[];
  documents: CandidateDocument[];
  tasks: CandidateTask[];
  submissions: {
    id: string;
    task_id: string;
    response: string;
    submitted_at: string;
  }[];
  messages: {
    id: string;
    body: string;
    direction: string;
    created_at: string;
  }[];
  preferences: {
    scope: PreferenceScope;
    granted: boolean;
    recorded_at: string;
  }[];
  consents: { purpose: string; granted: boolean; recorded_at: string }[];
  privacyRequests: {
    id: string;
    kind: string;
    status: string;
    created_at: string;
  }[];
};
export const STAGE_LABELS: Record<ApplicationStage, string> = {
  sourced: "Postulación recibida",
  screening: "Revisión inicial",
  interview: "Entrevistas",
  assessment: "Caso práctico",
  shortlisted: "Selección final",
  offer: "Oferta",
  hired: "Contratación confirmada",
  rejected: "Proceso finalizado",
  withdrawn: "Postulación retirada",
};
export function text(value: unknown, max: number, min = 0): string {
  if (
    typeof value !== "string" ||
    value.trim().length < min ||
    value.length > max
  )
    throw new Error("TALENT_INVALID_INPUT");
  return value.trim();
}
export function profileInput(input: Record<string, unknown>) {
  const full_name = text(input.full_name, 160, 1),
    headline = text(input.headline, 200);
  if (
    !Array.isArray(input.skills) ||
    input.skills.length > 60 ||
    !Array.isArray(input.experience) ||
    input.experience.length > 30
  )
    throw new Error("TALENT_INVALID_INPUT");
  const skills = [...new Set(input.skills.map((s) => text(s, 80, 1)))];
  const experience = input.experience.map((e) => {
    if (!e || typeof e !== "object") throw new Error("TALENT_INVALID_INPUT");
    return {
      role: text(e.role, 120, 1),
      company: text(e.company, 120, 1),
      period: text(e.period, 100),
      summary: text(e.summary, 800),
    };
  });
  if (JSON.stringify(experience).length > 25000)
    throw new Error("TALENT_INVALID_INPUT");
  return { full_name, headline, skills, experience };
}
export function latestPreferences(
  rows: PortalData["preferences"],
): Partial<Record<PreferenceScope, boolean>> {
  const result: Partial<Record<PreferenceScope, boolean>> = {};
  for (const row of [...rows].sort((a, b) =>
    b.recorded_at.localeCompare(a.recorded_at),
  ))
    if (!(row.scope in result)) result[row.scope] = row.granted;
  return result;
}
export function skillGaps(skills: string[], required: string[]) {
  const owned = new Set(
    skills.map((s) => s.trim().normalize("NFKC").toLocaleLowerCase("es")),
  );
  return required.filter(
    (s) => !owned.has(s.trim().normalize("NFKC").toLocaleLowerCase("es")),
  );
}
export function concierge(
  mode: string,
  vacancy: Vacancy | undefined,
  skills: string[],
) {
  const gaps = skillGaps(skills, vacancy?.required_skills ?? []);
  const focus = vacancy?.title ?? "tu próximo paso profesional";
  const steps =
    mode === "interview"
      ? [
          `Prepara una presentación de 60 segundos para ${focus}.`,
          "Practica una respuesta STAR: situación, tarea, acción y resultado. Usa una experiencia propia verificable.",
          "Ensaya: ¿qué aprendiste de un error? ¿Cómo priorizas? Prepara preguntas sobre expectativas y apoyo del equipo.",
        ]
      : mode === "case"
        ? [
            `Para un caso de ${focus}, aclara objetivo, restricciones, criterios y tiempo disponible.`,
            "Expón supuestos, compara dos alternativas y explica cómo validarías el resultado.",
            "Practica con datos ficticios. No incluyas información confidencial de empleadores anteriores.",
          ]
        : [
            `Define qué quieres aprender y qué condiciones necesitas para ${focus}.`,
            "Elige una competencia, practica un proyecto pequeño y conserva una evidencia verificable.",
            "Revisa tu avance en dos semanas y ajusta tu objetivo con una persona mentora.",
          ];
  return {
    steps,
    gaps,
    learning: gaps.map((skill) => ({
      skill,
      steps: [
        `Revisa los fundamentos de ${skill}.`,
        `Practica ${skill} en un caso pequeño.`,
        `Documenta y revisa una evidencia de ${skill}.`,
      ],
    })),
    disclaimer:
      "Orientación basada en tus habilidades declaradas y la vacante publicada. Esta guía no garantiza empleo y no constituye una evaluación de contratación. La decisión final corresponde al equipo humano.",
  };
}
