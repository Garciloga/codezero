/**
 * Bloque 5 / Fase 5.1: index of EXISTING navigation destinations only.
 * No user data, company data, paid provider content, or private search index.
 * Every destination retains its own server-side auth/entitlement checks.
 */
export const RESOURCE_LOCALES = Object.freeze(['es', 'en', 'pt', 'fr']);
export const RESOURCE_GROUPS = Object.freeze(['all', 'learn', 'career', 'collaborate', 'support']);

const entry = (id, href, group, access, es, en, pt, fr) => Object.freeze({
  id, href, group, access,
  i18n: Object.freeze({es, en, pt, fr}),
});

export const RESOURCE_INDEX = Object.freeze([
  entry('help', '/help', 'support', 'public',
    ['Centro de ayuda', 'Respuestas a dudas de aprendizaje, cuenta y privacidad.'],
    ['Help center', 'Answers about learning, accounts and privacy.'],
    ['Central de ajuda', 'Respostas sobre aprendizagem, contas e privacidade.'],
    ["Centre d’aide", 'Réponses sur la formation, les comptes et la confidentialité.']),
  entry('companies', '/guides/companies', 'support', 'public',
    ['Guía para empresas', 'Procedimientos y límites de la formación de equipos.'],
    ['Company guide', 'Procedures and limits for team learning.'],
    ['Guia para empresas', 'Procedimentos e limites da formação de equipes.'],
    ['Guide entreprise', 'Procédures et limites de la formation des équipes.']),
  entry('positions', '/positions', 'learn', 'conditional',
    ['Programas por puesto', 'Rutas, lecciones y evaluaciones según habilitación.'],
    ['Role-based programs', 'Paths, lessons and assessments when enabled.'],
    ['Programas por cargo', 'Trilhas, lições e avaliações quando habilitadas.'],
    ['Programmes par poste', 'Parcours, leçons et évaluations si activés.']),
  entry('skills', '/role-skills', 'learn', 'conditional',
    ['Práctica de habilidades', 'Laboratorios de práctica asociados con un puesto.'],
    ['Skills practice', 'Practice labs linked to a role.'],
    ['Prática de habilidades', 'Laboratórios de prática associados a um cargo.'],
    ['Pratique des compétences', 'Ateliers de pratique liés à un poste.']),
  entry('growth', '/growth', 'career', 'session',
    ['Desarrollo profesional', 'Hitos, plan de crecimiento y evidencias personales.'],
    ['Career development', 'Milestones, growth plans and personal evidence.'],
    ['Desenvolvimento profissional', 'Marcos, planos de crescimento e evidências pessoais.'],
    ['Développement professionnel', 'Étapes, plans de progression et preuves personnelles.']),
  entry('employment', '/employment-kit', 'career', 'plan',
    ['Kit de empleabilidad', 'Plantillas para CV, entrevista y seguimiento, según plan.'],
    ['Career toolkit', 'CV, interview and application templates, by plan.'],
    ['Kit de empregabilidade', 'Modelos de currículo, entrevista e candidaturas, conforme plano.'],
    ["Kit d’employabilité", 'Modèles de CV, entretien et candidatures, selon l’offre.']),
  entry('portfolio', '/portfolio', 'career', 'session',
    ['Portafolio', 'Consulta tus propios proyectos y evidencias autorizadas.'],
    ['Portfolio', 'Review your own projects and approved evidence.'],
    ['Portfólio', 'Consulte seus projetos e evidências autorizadas.'],
    ['Portfolio', 'Consultez vos projets et justificatifs autorisés.']),
  entry('community', '/community', 'collaborate', 'optin',
    ['Comunidad', 'Conversaciones moderadas con participación voluntaria.'],
    ['Community', 'Moderated conversations with optional participation.'],
    ['Comunidade', 'Conversas moderadas com participação voluntária.'],
    ['Communauté', 'Échanges modérés avec participation volontaire.']),
  entry('mentoring', '/mentoring', 'collaborate', 'conditional',
    ['Mentorías', 'Acompañamiento disponible según permisos y configuración.'],
    ['Mentoring', 'Guidance subject to access and configuration.'],
    ['Mentoria', 'Orientação conforme acesso e configuração.'],
    ['Mentorat', 'Accompagnement selon les droits et la configuration.']),
]);

const fold = value => String(value ?? '').normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('und').trim();

/** Text-searches the small public metadata index, never a private document. */
export function searchResources({q = '', group = 'all', locale = 'es'} = {}) {
  const language = RESOURCE_LOCALES.includes(locale) ? locale : 'es';
  const selected = RESOURCE_GROUPS.includes(group) ? group : 'all';
  const terms = fold(typeof q === 'string' ? q.slice(0, 120) : '').split(/\s+/).filter(Boolean);
  return RESOURCE_INDEX.filter(item => {
    if (selected !== 'all' && item.group !== selected) return false;
    const [title, summary] = item.i18n[language];
    const haystack = fold(title + ' ' + summary);
    return terms.every(term => haystack.includes(term));
  }).map(item => ({
    id: item.id,
    href: item.href,
    group: item.group,
    access: item.access,
    title: item.i18n[language][0],
    summary: item.i18n[language][1],
  }));
}
