// Ticket classification defaults to unknown, never silently to "technical".
// Only verified Nara draft hints and modules present in the current form qualify.
const CATEGORIES=Object.freeze(['cuenta','aprendizaje','facturacion','tutor_ia','certificado','privacidad','tecnico','otro']);
export function getNaraTicketFormClassification(draft,modules) {
  const category=typeof draft?.category==='string' && CATEGORIES.includes(draft.category)
    ? draft.category : '';
  const affected=typeof draft?.affectedModule==='string' ? draft.affectedModule : '';
  const module=Array.isArray(modules) && modules.some(item=>item && typeof item==='object' &&
    Object.hasOwn(item,'id') && item.id===affected) ? affected : '';
  return Object.freeze({category,module});
}
