/**
 * Empty next-step state must be based on actual completion evidence, never
 * inferred from an empty curriculum or zero progress.
 */
export function nextStepEmptyState(verifiedCompletion) {
  if(verifiedCompletion === true) {
    return {
      title: 'Tu ruta está completada',
      description: 'Tu certificación está disponible.',
      href: '/certificate',
      action: 'Ver certificado'
    };
  }
  return {
    title: 'Aún no hay actividades disponibles',
    description: 'Todavía no hay actividades de aprendizaje asignadas o publicadas para tu cuenta.',
    href: null,
    action: null
  };
}
