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
  entry('mobility', '/growth/mobility', 'career', 'conditional',
    ['Movilidad interna', 'Compara tu evidencia con los puestos que existen en tu empresa.'],
    ['Internal mobility', 'Compare your evidence with the roles in your company.'],
    ['Mobilidade interna', 'Compare sua evidência com os cargos da sua empresa.'],
    ['Mobilité interne', 'Comparez vos preuves aux postes de votre entreprise.']),
  // 5.1/5.2: more existing destinations, so the center covers practice and collaboration too.
  entry('practice', '/practicar', 'learn', 'session',
    ['Practicar', 'Casos, simulaciones y laboratorios para practicar decisiones.'],
    ['Practice', 'Cases, simulations and labs to practice decisions.'],
    ['Praticar', 'Casos, simulações e laboratórios para praticar decisões.'],
    ['S’exercer', 'Cas, simulations et ateliers pour pratiquer les décisions.']),
  entry('weekly', '/weekly-cases', 'learn', 'session',
    ['Casos semanales', 'Un caso nuevo cada semana para practicar en poco tiempo.'],
    ['Weekly cases', 'A new case every week to practice in a short time.'],
    ['Casos semanais', 'Um caso novo a cada semana para praticar em pouco tempo.'],
    ['Cas hebdomadaires', 'Un nouveau cas chaque semaine pour s’exercer rapidement.']),
  entry('simulator', '/simulator', 'learn', 'conditional',
    ['Simulador de situaciones', 'Decisiones de trabajo en casos ficticios con retroalimentación inmediata.'],
    ['Situation simulator', 'Work decisions in fictional cases with instant feedback.'],
    ['Simulador de situações', 'Decisões de trabalho em casos fictícios com retorno imediato.'],
    ['Simulateur de situations', 'Décisions professionnelles dans des cas fictifs avec retour immédiat.']),
  entry('tool-labs', '/tool-labs', 'learn', 'conditional',
    ['Laboratorios de herramientas', 'Hojas de cálculo, CRM, mesa de ayuda y SQL con datos ficticios.'],
    ['Tool labs', 'Spreadsheets, CRM, help desk and SQL with fictional data.'],
    ['Laboratórios de ferramentas', 'Planilhas, CRM, help desk e SQL com dados fictícios.'],
    ['Ateliers d’outils', 'Tableurs, CRM, support et SQL avec des données fictives.']),
  entry('certificates', '/certificates', 'career', 'session',
    ['Mis certificados', 'Certificados emitidos y su verificación pública.'],
    ['My certificates', 'Issued certificates and their public verification.'],
    ['Meus certificados', 'Certificados emitidos e sua verificação pública.'],
    ['Mes certificats', 'Certificats délivrés et leur vérification publique.']),
  entry('news', '/news', 'support', 'session',
    ['Novedades', 'Cambios recientes de Garciloga explicados en corto.'],
    ['What’s new', 'Recent Garciloga changes, briefly explained.'],
    ['Novidades', 'Mudanças recentes da Garciloga explicadas brevemente.'],
    ['Nouveautés', 'Les changements récents de Garciloga, en bref.']),
]);

/** 5.2: how participation works in each collaborative space; shown before opening it. */
export const COLLABORATION_RULES = Object.freeze({
  community: Object.freeze({es:'Participas con alias, puedes retirarte cuando quieras y cada publicación pasa por moderación y reportes.',en:'You take part with an alias, can leave at any time, and every post goes through moderation and reports.',pt:'Você participa com apelido, pode sair quando quiser e cada publicação passa por moderação e denúncias.',fr:'Vous participez sous un pseudonyme, pouvez partir à tout moment, et chaque publication passe par la modération et les signalements.'}),
  mentoring: Object.freeze({es:'Solicitar una sesión no genera cobros; se confirma según disponibilidad y tus datos solo los ve la persona mentora.',en:'Requesting a session does not charge you; it is confirmed by availability and only the mentor sees your details.',pt:'Solicitar uma sessão não gera cobrança; é confirmada conforme disponibilidade e só a pessoa mentora vê seus dados.',fr:'Demander une séance n’entraîne aucun frais ; elle est confirmée selon les disponibilités et seule la personne mentor voit vos informations.'}),
});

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
