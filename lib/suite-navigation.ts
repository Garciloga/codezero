/**
 * Canonical navigation taxonomy for the authenticated Garciloga workspace.
 *
 * Presentation only: destinations must first come from navigationForWorkspace(),
 * which applies the existing server-supplied context and feature flags. Neither
 * this registry nor menu visibility grants permissions or paid entitlements.
 *
 * Keep feature ownership separate from cross-suite links: a path has exactly one
 * navigation home, while dashboards may link to it from several workflows.
 */
export const SUITE_CATALOG = [
  { id: 'home', title: 'INICIO', icon: 'home', customerFacing: false },
  { id: 'academy', title: 'ACADEMY', icon: 'academy', customerFacing: true },
  { id: 'prisma', title: 'PRISMA', icon: 'prisma', customerFacing: true },
  { id: 'skills', title: 'SKILLS INTELLIGENCE', icon: 'competency', customerFacing: true },
  { id: 'growth', title: 'GROWTH & CAREER', icon: 'route', customerFacing: true },
  { id: 'people', title: 'PEOPLE & TEAMS', icon: 'team', customerFacing: true },
  { id: 'workforce', title: 'WORKFORCE', icon: 'clock', customerFacing: true },
  { id: 'intelligence', title: 'BUSINESS INTELLIGENCE', icon: 'analytics', customerFacing: true },
  { id: 'talent', title: 'TALENT', icon: 'person', customerFacing: true },
  { id: 'account', title: 'CUENTA Y AYUDA', icon: 'settings', customerFacing: false },
  { id: 'operator', title: 'OPERACIÓN GARCILOGA', icon: 'administration', customerFacing: false },
  { id: 'other', title: 'OTRAS HERRAMIENTAS', icon: 'compass', customerFacing: false }
] as const;

export type SuiteId = (typeof SUITE_CATALOG)[number]['id'];
export type SuiteNavGroup = { title: string; items: string[][] };

const TEAM_DESTINATIONS: Readonly<Record<string, SuiteId>> = {
  academy: 'academy', courses: 'academy', assign: 'academy', playbooks: 'academy',
  eco: 'academy', 'training-campaigns': 'academy', league: 'academy',
  skills: 'skills', 'project-proof': 'skills', 'enterprise-projects': 'skills',
  'growth-plan': 'growth', 'mentor-match': 'growth', 'mentoring-sessions': 'growth',
  organization: 'people', people: 'people', progress: 'people', tasks: 'people',
  onboarding: 'people', 'my-onboarding': 'people', 'one-on-ones': 'people',
  messages: 'people', endorsements: 'people',
  impact: 'intelligence', radar: 'intelligence', readiness: 'intelligence',
  succession: 'intelligence', monthly: 'intelligence',
  invite: 'account', permissions: 'account', billing: 'account',
  modules: 'account', capabilities: 'account', 'mi-plan': 'account', licenses: 'account', history: 'account',
  continuity: 'account', settings: 'account',
};

/** A canonical home for a permitted link; never a permission check. */
export function suiteForHref(href: string): SuiteId {
  const path = href.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  if (path === '/inicio' || path === '/dashboard') return 'home';
  if (path === '/admin' || path.startsWith('/admin/')) return 'operator';
  if (path === '/talent' || path.startsWith('/talent/')) return 'talent';
  if (path === '/asistencia' || path.startsWith('/asistencia/') || path === '/time-off' || path.startsWith('/time-off/')) return 'workforce';
  // Attendance settings are reached through an anchor in the shared settings page.
  if (path === '/ajustes' && href.includes('#asistencia')) return 'workforce';
  // Inventory 360° (Assets y Operations) vive junto a la operación de la fuerza laboral.
  if (path === '/inventario' || path.startsWith('/inventario/')) return 'workforce';
  // Archivero de documentos: incluido en todos los planes, vive junto a las personas.
  if (path === '/documentos' || path.startsWith('/documentos/')) return 'people';
  // Gastos y viajes: incluidos en todos los planes, como el archivero.
  if (path === '/viajes' || path.startsWith('/viajes/')) return 'people';
  if (path === '/gastos' || path.startsWith('/gastos/')) return 'people';
  if (path === '/offboarding' || path.startsWith('/offboarding/')) return 'people';
  if (path === '/ajustes' || path === '/profile') return 'account';

  const team = path.match(/^\/teams\/[^/]+(?:\/([^/]+))?(?:\/|$)/);
  if (team) return team[1] ? (TEAM_DESTINATIONS[team[1]] ?? 'other') : 'people';

  if (path === '/organizations/free' || path.startsWith('/organizations/free/')) return 'people';
  if (path === '/one-on-one' || path === '/desempeno' || path === '/community') return 'people';
  if (path === '/detroid' || path.startsWith('/detroid/')) return 'prisma';

  if (path === '/role-training/career-map' || path.startsWith('/role-training/career-map/'))
    return 'growth';
  if (path === '/plan-90' || path === '/mentoring' || path === '/oportunidades'
    || path === '/mi-carrera' || path === '/mi-evolucion' || path === '/misiones'
    || path === '/radar-profesional' || path.startsWith('/growth/'))
    return 'growth';

  if (path === '/competencies' || path === '/role-skills'
    || path === '/project-proof' || path === '/pasaporte'
    || path === '/portfolio' || path === '/skillproof'
    || path === '/certificates' || path === '/certificate'
    || path === '/diplomas' || path.startsWith('/verificar')
    || path === '/role-training/approval-flow')
    return 'skills';

  if (path === '/analytics' || path.startsWith('/analytics/')
    || path === '/bi' || path.startsWith('/bi/'))
    return 'intelligence';

  if (path === '/courses' || path.startsWith('/courses/')
    || path === '/practicar' || path === '/practice'
    || path === '/weekly-cases' || path === '/positions' || path.startsWith('/positions/')
    || path === '/role-training' || path.startsWith('/role-training/')
    || path === '/workshops' || path === '/technical-addon'
    || path === '/learn' || path.startsWith('/learn/'))
    return 'academy';

  if (path === '/modules' || path === '/my-modules' || path === '/suite-desarrollo'
    || path === '/overview' || path === '/como-funciona'
    || path === '/notifications' || path === '/news'
    || path === '/resources' || path === '/descargas'
    || path === '/help' || path === '/mobile')
    return 'account';

  // Unknown future routes remain visible instead of silently falling into Academy.
  return 'other';
}

/**
 * Regroup already-authorized destinations without changing URL, role, feature
 * flag, contract, route order within a suite, or data access. Duplicate hrefs
 * are deduplicated by the same canonical URL, never by label.
 */
export function organizeSuiteNavigation(groups: readonly SuiteNavGroup[]): SuiteNavGroup[] {
  const buckets = new Map<SuiteId, string[][]>(SUITE_CATALOG.map(s => [s.id, [] as string[][]] as const));
  const seen = new Set<string>();
  for (const group of groups) for (const item of group.items) {
    const href = item[1];
    if (!href || seen.has(href)) continue;
    seen.add(href);
    buckets.get(suiteForHref(href))!.push(item);
  }
  return SUITE_CATALOG.flatMap(s => {
    const items=buckets.get(s.id)??[];
    if(!items.length)return [];
    // Time Off remains a workforce entitlement, but is not a sub-menu of Clock In.
    // Preserve the same verified links and ordering; change presentation only.
    if(s.id==='workforce'){
      const timeOff=items.filter(item=>item[1].startsWith('/time-off'));
      const attendance=items.filter(item=>!item[1].startsWith('/time-off'));
      return [
        ...(attendance.length?[{title:'CLOCK IN · TIME TRACKING',items:attendance}]:[]),
        ...(timeOff.length?[{title:'TIME OFF',items:timeOff}]:[])
      ];
    }
    return [{title:s.title,items}];
  });
}

export const SUITE_GROUP_ICONS: Readonly<Record<string, string>> = {
  ...Object.fromEntries(SUITE_CATALOG.map(s => [s.title, s.icon])),
  'CLOCK IN · TIME TRACKING':'clock',
  'TIME OFF':'approval',
};
