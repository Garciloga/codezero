// Copy for pages seen by people OUTSIDE the company (external 360 reviewers, screening candidates).
// They may not read Spanish, so these pages follow the visitor's locale (es/en/pt/fr).
export type ExternalLocale = "es" | "en" | "pt" | "fr";
export const externalLocale = (l: string): ExternalLocale => (["en", "pt", "fr"].includes(l) ? (l as ExternalLocale) : "es");
export const dateLocale: Record<ExternalLocale, string> = { es: "es-MX", en: "en-US", pt: "pt-BR", fr: "fr-FR" };

const FEEDBACK = {
  es: {
    unavailableTitle: "Invitación no disponible",
    unavailable: "El enlace venció, ya se respondió o fue revocado. Si crees que es un error, contacta a la empresa que te invitó.",
    title: (s: string) => `Retroalimentación sobre ${s}`, expires: "vence el",
    intro: "Tu opinión ayuda a esta persona a desarrollarse. Tus respuestas son confidenciales y solo se muestran promediadas con al menos 3 respuestas. No necesitas crear una cuenta y no verás información interna de la empresa.",
    q: { communication: "Comunicación: explica con claridad y responde a tiempo", collaboration: "Colaboración: trabaja contigo para resolver", delivery: "Entrega: cumple lo acordado con calidad", professionalism: "Profesionalismo: trato respetuoso y confiable" },
    scale: "1 = muy por debajo de lo esperado · 5 = excelente", comment: "Comentario opcional (no incluyas datos personales)",
    submit: "Enviar respuesta", thanks: "Gracias. Tu respuesta quedó registrada de forma confidencial.",
    error: "No se pudo registrar tu respuesta. Revisa que calificaste los cuatro aspectos y que el enlace siga vigente.",
  },
  en: {
    unavailableTitle: "Invitation unavailable",
    unavailable: "This link has expired, was already answered or was revoked. If you think this is a mistake, contact the company that invited you.",
    title: (s: string) => `Feedback about ${s}`, expires: "expires on",
    intro: "Your view helps this person grow. Your answers are confidential and are only shown averaged with at least 3 responses. You don't need an account and you won't see any internal company information.",
    q: { communication: "Communication: explains clearly and replies on time", collaboration: "Collaboration: works with you to solve problems", delivery: "Delivery: meets commitments with quality", professionalism: "Professionalism: respectful and reliable" },
    scale: "1 = well below expectations · 5 = excellent", comment: "Optional comment (do not include personal data)",
    submit: "Send response", thanks: "Thank you. Your response was recorded confidentially.",
    error: "Your response could not be recorded. Make sure you rated all four aspects and the link is still valid.",
  },
  pt: {
    unavailableTitle: "Convite indisponível",
    unavailable: "O link expirou, já foi respondido ou foi revogado. Se achar que é um erro, entre em contato com a empresa que convidou você.",
    title: (s: string) => `Feedback sobre ${s}`, expires: "expira em",
    intro: "Sua opinião ajuda esta pessoa a se desenvolver. Suas respostas são confidenciais e só aparecem em média com pelo menos 3 respostas. Você não precisa criar conta e não verá informações internas da empresa.",
    q: { communication: "Comunicação: explica com clareza e responde no prazo", collaboration: "Colaboração: trabalha com você para resolver", delivery: "Entrega: cumpre o combinado com qualidade", professionalism: "Profissionalismo: trato respeitoso e confiável" },
    scale: "1 = muito abaixo do esperado · 5 = excelente", comment: "Comentário opcional (não inclua dados pessoais)",
    submit: "Enviar resposta", thanks: "Obrigado. Sua resposta foi registrada de forma confidencial.",
    error: "Não foi possível registrar sua resposta. Verifique se avaliou os quatro aspectos e se o link ainda é válido.",
  },
  fr: {
    unavailableTitle: "Invitation indisponible",
    unavailable: "Ce lien a expiré, a déjà reçu une réponse ou a été révoqué. Si vous pensez qu'il s'agit d'une erreur, contactez l'entreprise qui vous a invité.",
    title: (s: string) => `Retour sur ${s}`, expires: "expire le",
    intro: "Votre avis aide cette personne à progresser. Vos réponses sont confidentielles et ne sont affichées qu'en moyenne, à partir de 3 réponses. Aucun compte n'est nécessaire et vous ne verrez aucune information interne.",
    q: { communication: "Communication : s'exprime clairement et répond à temps", collaboration: "Collaboration : travaille avec vous pour résoudre", delivery: "Livraison : tient ses engagements avec qualité", professionalism: "Professionnalisme : respectueux et fiable" },
    scale: "1 = très en dessous des attentes · 5 = excellent", comment: "Commentaire facultatif (n'incluez pas de données personnelles)",
    submit: "Envoyer la réponse", thanks: "Merci. Votre réponse a été enregistrée de façon confidentielle.",
    error: "Votre réponse n'a pas pu être enregistrée. Vérifiez que vous avez noté les quatre aspects et que le lien est toujours valide.",
  },
} as const;

const CONSENT = {
  es: {
    unavailableTitle: "Enlace no disponible",
    unavailable: "El enlace venció o no es válido. Si quieres retirar un consentimiento que ya diste, usa el mismo enlace que recibiste o contacta a la empresa.",
    title: "Autorización de verificación",
    ask: (org: string, role: string) => `${org} te pide autorización para verificar la información que tú aportes para el puesto ${role}.`,
    purpose: "Finalidad", company: "La empresa",
    points: ["Solo se revisa lo que tú entregues o autorices: identificación, CURP y NSS que proporciones, constancias, historial laboral, referencias, estudios y certificaciones.",
      "Una persona del equipo revisa cada punto. No hay calificación automática ni consultas a portales oficiales en tu nombre.",
      "Puedes retirar tu consentimiento en cualquier momento desde este enlace; al hacerlo se borran los resúmenes de evidencia del caso."],
    warning: "No envíes documentos personales por correo ni por formularios sin protección.",
    confirm: "Leí la finalidad y autorizo la verificación de la información que yo aporte.",
    grant: "Autorizar", decline: "No autorizo", granted: "Autorizaste la verificación.", withdraw: "Retirar mi consentimiento",
    declined: "No autorizaste la verificación. El caso quedó cancelado.",
    withdrawn: "Retiraste tu consentimiento. El caso quedó cancelado y se borraron los resúmenes de evidencia.",
    error: "No fue posible registrar tu decisión. Revisa si el enlace sigue vigente.",
  },
  en: {
    unavailableTitle: "Link unavailable",
    unavailable: "This link has expired or is not valid. To withdraw consent you already gave, use the same link you received or contact the company.",
    title: "Verification authorization",
    ask: (org: string, role: string) => `${org} asks for your authorization to verify the information you provide for the ${role} position.`,
    purpose: "Purpose", company: "The company",
    points: ["Only what you provide or authorize is reviewed: ID, the CURP and NSS you share, certificates, work history, references, studies and certifications.",
      "A person on the team reviews each item. There is no automatic scoring and no official portals are queried on your behalf.",
      "You can withdraw your consent at any time from this link; doing so deletes the evidence summaries of the case."],
    warning: "Do not send personal documents by email or through unprotected forms.",
    confirm: "I read the purpose and authorize verification of the information I provide.",
    grant: "Authorize", decline: "I do not authorize", granted: "You authorized the verification.", withdraw: "Withdraw my consent",
    declined: "You did not authorize the verification. The case was cancelled.",
    withdrawn: "You withdrew your consent. The case was cancelled and evidence summaries were deleted.",
    error: "Your decision could not be recorded. Check whether the link is still valid.",
  },
  pt: {
    unavailableTitle: "Link indisponível",
    unavailable: "O link expirou ou não é válido. Para retirar um consentimento já dado, use o mesmo link recebido ou contate a empresa.",
    title: "Autorização de verificação",
    ask: (org: string, role: string) => `${org} pede sua autorização para verificar as informações que você fornecer para a vaga ${role}.`,
    purpose: "Finalidade", company: "A empresa",
    points: ["Só é revisado o que você entregar ou autorizar: identificação, CURP e NSS que você informar, comprovantes, histórico profissional, referências, estudos e certificações.",
      "Uma pessoa da equipe revisa cada item. Não há pontuação automática nem consultas a portais oficiais em seu nome.",
      "Você pode retirar seu consentimento a qualquer momento por este link; ao fazê-lo, os resumos de evidência do caso são apagados."],
    warning: "Não envie documentos pessoais por e-mail nem por formulários sem proteção.",
    confirm: "Li a finalidade e autorizo a verificação das informações que eu fornecer.",
    grant: "Autorizar", decline: "Não autorizo", granted: "Você autorizou a verificação.", withdraw: "Retirar meu consentimento",
    declined: "Você não autorizou a verificação. O caso foi cancelado.",
    withdrawn: "Você retirou seu consentimento. O caso foi cancelado e os resumos de evidência foram apagados.",
    error: "Não foi possível registrar sua decisão. Verifique se o link ainda é válido.",
  },
  fr: {
    unavailableTitle: "Lien indisponible",
    unavailable: "Ce lien a expiré ou n'est pas valide. Pour retirer un consentement déjà donné, utilisez le même lien ou contactez l'entreprise.",
    title: "Autorisation de vérification",
    ask: (org: string, role: string) => `${org} vous demande l'autorisation de vérifier les informations que vous fournissez pour le poste ${role}.`,
    purpose: "Finalité", company: "L'entreprise",
    points: ["Seul ce que vous fournissez ou autorisez est examiné : pièce d'identité, CURP et NSS communiqués, attestations, parcours professionnel, références, études et certifications.",
      "Une personne de l'équipe examine chaque point. Aucune notation automatique ni consultation de portails officiels en votre nom.",
      "Vous pouvez retirer votre consentement à tout moment depuis ce lien ; les résumés de preuves du dossier sont alors supprimés."],
    warning: "N'envoyez pas de documents personnels par e-mail ni via des formulaires non protégés.",
    confirm: "J'ai lu la finalité et j'autorise la vérification des informations que je fournis.",
    grant: "Autoriser", decline: "Je n'autorise pas", granted: "Vous avez autorisé la vérification.", withdraw: "Retirer mon consentement",
    declined: "Vous n'avez pas autorisé la vérification. Le dossier a été annulé.",
    withdrawn: "Vous avez retiré votre consentement. Le dossier a été annulé et les résumés de preuves supprimés.",
    error: "Votre décision n'a pas pu être enregistrée. Vérifiez si le lien est toujours valide.",
  },
} as const;

export const feedbackCopy = (l: ExternalLocale) => FEEDBACK[l];
export const consentCopy = (l: ExternalLocale) => CONSENT[l];
export type FeedbackFormCopy = { q: Record<string, string>; scale: string; comment: string; submit: string; thanks: string; error: string };
export type ConsentDecisionCopy = { confirm: string; grant: string; decline: string; granted: string; withdraw: string; declined: string; withdrawn: string; error: string };
