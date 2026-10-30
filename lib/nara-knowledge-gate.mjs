// Nara-only editorial gate. Never assume a public FAQ is accurate merely because it is published.
// Content is exact-pinned: any editorial change requires an explicit re-review of this file.
// Fail closed. This gate does not change what the independent /help FAQ catalog displays.
const APPROVED = Object.freeze({
  'practica-seguridad': Object.freeze({
    question:'¿Puedo pegar credenciales o datos de clientes?',
    answer:'Usa únicamente datos ficticios. No introduzcas contraseñas, tokens, datos personales de terceros ni información confidencial.',
    category:'Práctica ejecutable'
  }),
  'practica-recuperacion': Object.freeze({
    question:'¿Qué hago si una ejecución falla?',
    answer:'Revisa el mensaje, reduce el ejemplo y compara lo esperado con lo obtenido. Si persiste, abre un ticket con pasos y el error, sin credenciales.',
    category:'Práctica ejecutable'
  })
});

export function isNaraApprovedFaq(item) {
  if (!item || typeof item !== 'object' || typeof item.slug !== 'string' ||
      !Object.hasOwn(APPROVED,item.slug)) return false;
  const approved=APPROVED[item.slug];
  return item.question===approved.question && item.answer===approved.answer &&
    item.category===approved.category;
}

export function filterNaraApprovedFaqs(faqs) {
  if(!Array.isArray(faqs)) return [];
  return faqs.filter(isNaraApprovedFaq);
}

export function naraApprovedSlugList() {
  return Object.keys(APPROVED);
}
