// Server-only launch gate copy (F10–F14) in all four supported locales.
type GateTitles = Record<string, string>;
type LaunchCopy = {
  module: string; moduleDesc: string; badge: string; title: string; intro: string; back: string;
  sha: string; unknownSha: string; decision: string; go: string; noGo: string; mandatory: string; optional: string;
  evidenceLocal: string; evidenceServer: string; evidenceUnavailable: string; evidenceNone: string; command: string; reason: string; caution: string;
  kind: Record<'local' | 'qa' | 'human' | 'owner', string>;
  state: Record<'pass' | 'fail' | 'blocked' | 'pending' | 'stale' | 'invalid', string>;
  fronts: Record<'F10' | 'F11' | 'F12' | 'F13' | 'F14', string>;
  gates: GateTitles;
};

const es: LaunchCopy = {
  module: 'Plataforma y lanzamiento', moduleDesc: 'Puertas de salida F10–F14 verificadas por SHA.', badge: 'F10–F14', title: 'Plataforma y lanzamiento',
  intro: 'Estado de las puertas obligatorias para la SHA desplegada. Solo cuenta la evidencia de esa SHA exacta; GitHub Actions (#85) es opcional y no entra en el porcentaje.',
  back: 'Volver al centro interno', sha: 'SHA evaluada', unknownSha: 'SHA no disponible en este entorno', decision: 'Decisión', go: 'GO', noGo: 'NO-GO',
  mandatory: 'obligatorias aprobadas', optional: 'Opcional',
  evidenceLocal: 'Evidencia cargada desde el runner local de esta SHA.',
  evidenceServer: 'Evidencia leída del registro del servidor (Supabase) para esta SHA.',
  evidenceUnavailable: 'No se pudo leer el registro de evidencia del servidor: por seguridad todas las puertas aparecen pendientes.',
  evidenceNone: 'No hay evidencia de esta SHA en el servidor: todas las puertas aparecen pendientes. Genérala con el runner local y publícala con --publish.',
  command: 'Comando', reason: 'Motivo',
  caution: 'Un GO es condición para entrar a la Zona de abordaje (PR #76), no autorización de despliegue. Esta vista es de solo lectura.',
  kind: {local: 'Local', qa: 'QA', human: 'Revisión humana', owner: 'Propietario'},
  state: {pass: 'Aprobada', fail: 'Fallida', blocked: 'Bloqueada', pending: 'Pendiente', stale: 'Otra SHA', invalid: 'Inválida'},
  fronts: {F10: 'Infraestructura', F11: 'Academia y GRC', F12: 'Android y móvil', F13: 'Legal y comercial', F14: 'QA y lanzamiento'},
  gates: {
    'F10-CLEAN-TREE': 'Checkout limpio en la SHA exacta', 'F10-DEPENDENCY-AUDIT': 'Auditoría npm sin vulnerabilidades altas', 'F10-TYPECHECK': 'TypeScript sin errores',
    'F10-BUILD': 'Next build sobre la SHA', 'F10-PLATFORM-CONFIG': 'Cabeceras de seguridad y exclusión de previews', 'F10-GITHUB-ACTIONS': 'GitHub Actions CI (tras los primeros clientes)',
    'F11-CURRICULUM-AUDIT': 'Auditoría editorial de puestos publicados', 'F11-COURSE-CONTRACT': 'Contrato curso/nivel/organización (#86) en QA', 'F11-GRC-EDITORIAL': 'Revisión editorial humana de GRC',
    'F12-RELEASE-SOURCE': 'Fuente Android sin depuración ni secretos', 'F12-SIGNED-BUILD': 'APK/AAB con firma comercial', 'F12-PHYSICAL-QA': 'QA en dispositivo físico',
    'F13-LEGAL-PAGES': 'Términos, privacidad y reembolsos publicados', 'F13-LEGAL-REVIEW': 'Revisión jurídica de políticas', 'F13-TAX-REVIEW': 'Revisión fiscal/CFDI con contador',
    'F14-UNIT-SUITE': 'Suite unitaria completa de la rama', 'F14-E2E-ENTERPRISE': 'E2E empresariales íntegros (35/35)', 'F14-STRIPE-TEST': 'Cobro y webhook en Stripe Test',
    'F14-ROLLBACK-DRILL': 'Simulacro de rollback del producto', 'F14-OWNER-AUTHORIZATION': 'Autorización expresa del propietario'
  }
};

const en: LaunchCopy = {
  module: 'Platform and launch', moduleDesc: 'F10–F14 release gates verified per SHA.', badge: 'F10–F14', title: 'Platform and launch',
  intro: 'Status of the mandatory gates for the deployed SHA. Only evidence for that exact SHA counts; GitHub Actions (#85) is optional and excluded from the percentage.',
  back: 'Back to internal center', sha: 'Evaluated SHA', unknownSha: 'SHA not available in this environment', decision: 'Decision', go: 'GO', noGo: 'NO-GO',
  mandatory: 'mandatory gates passed', optional: 'Optional',
  evidenceLocal: 'Evidence loaded from the local runner for this SHA.',
  evidenceServer: 'Evidence read from the server ledger (Supabase) for this SHA.',
  evidenceUnavailable: 'The server evidence ledger could not be read: for safety every gate shows as pending.',
  evidenceNone: 'No evidence for this SHA on the server: every gate shows as pending. Produce it with the local runner and publish it with --publish.',
  command: 'Command', reason: 'Reason',
  caution: 'A GO is a prerequisite to enter the landing zone (PR #76), not a deployment authorization. This view is read-only.',
  kind: {local: 'Local', qa: 'QA', human: 'Human review', owner: 'Owner'},
  state: {pass: 'Passed', fail: 'Failed', blocked: 'Blocked', pending: 'Pending', stale: 'Other SHA', invalid: 'Invalid'},
  fronts: {F10: 'Infrastructure', F11: 'Academy and GRC', F12: 'Android and mobile', F13: 'Legal and commercial', F14: 'QA and launch'},
  gates: {
    'F10-CLEAN-TREE': 'Clean checkout at the exact SHA', 'F10-DEPENDENCY-AUDIT': 'npm audit without high vulnerabilities', 'F10-TYPECHECK': 'TypeScript passes',
    'F10-BUILD': 'Next build at the SHA', 'F10-PLATFORM-CONFIG': 'Security headers and preview exclusions', 'F10-GITHUB-ACTIONS': 'GitHub Actions CI (after first customers)',
    'F11-CURRICULUM-AUDIT': 'Editorial audit of published positions', 'F11-COURSE-CONTRACT': 'Course/level/organization contract (#86) in QA', 'F11-GRC-EDITORIAL': 'Human editorial review of GRC',
    'F12-RELEASE-SOURCE': 'Android release source without debugging or secrets', 'F12-SIGNED-BUILD': 'Commercially signed APK/AAB', 'F12-PHYSICAL-QA': 'Physical device QA',
    'F13-LEGAL-PAGES': 'Terms, privacy and refunds published', 'F13-LEGAL-REVIEW': 'Legal review of policies', 'F13-TAX-REVIEW': 'Tax/CFDI review with an accountant',
    'F14-UNIT-SUITE': 'Full branch unit suite', 'F14-E2E-ENTERPRISE': 'Complete enterprise E2E scenarios (35/35)', 'F14-STRIPE-TEST': 'Stripe Test charge and webhook',
    'F14-ROLLBACK-DRILL': 'Product rollback drill', 'F14-OWNER-AUTHORIZATION': 'Explicit owner authorization'
  }
};

const pt: LaunchCopy = {
  module: 'Plataforma e lançamento', moduleDesc: 'Portões de saída F10–F14 verificados por SHA.', badge: 'F10–F14', title: 'Plataforma e lançamento',
  intro: 'Status dos portões obrigatórios para o SHA implantado. Só conta a evidência desse SHA exato; o GitHub Actions (#85) é opcional e fica fora da porcentagem.',
  back: 'Voltar ao centro interno', sha: 'SHA avaliado', unknownSha: 'SHA indisponível neste ambiente', decision: 'Decisão', go: 'GO', noGo: 'NO-GO',
  mandatory: 'obrigatórios aprovados', optional: 'Opcional',
  evidenceLocal: 'Evidência carregada do runner local para este SHA.',
  evidenceServer: 'Evidência lida do registro do servidor (Supabase) para este SHA.',
  evidenceUnavailable: 'Não foi possível ler o registro de evidências do servidor: por segurança todos os portões aparecem pendentes.',
  evidenceNone: 'Não há evidência deste SHA no servidor: todos os portões aparecem pendentes. Gere-a com o runner local e publique com --publish.',
  command: 'Comando', reason: 'Motivo',
  caution: 'Um GO é condição para entrar na zona de pouso (PR #76), não autorização de implantação. Esta visão é somente leitura.',
  kind: {local: 'Local', qa: 'QA', human: 'Revisão humana', owner: 'Proprietário'},
  state: {pass: 'Aprovado', fail: 'Falhou', blocked: 'Bloqueado', pending: 'Pendente', stale: 'Outro SHA', invalid: 'Inválido'},
  fronts: {F10: 'Infraestrutura', F11: 'Academia e GRC', F12: 'Android e mobile', F13: 'Jurídico e comercial', F14: 'QA e lançamento'},
  gates: {
    'F10-CLEAN-TREE': 'Checkout limpo no SHA exato', 'F10-DEPENDENCY-AUDIT': 'npm audit sem vulnerabilidades altas', 'F10-TYPECHECK': 'TypeScript sem erros',
    'F10-BUILD': 'Next build no SHA', 'F10-PLATFORM-CONFIG': 'Cabeçalhos de segurança e exclusão de previews', 'F10-GITHUB-ACTIONS': 'GitHub Actions CI (após os primeiros clientes)',
    'F11-CURRICULUM-AUDIT': 'Auditoria editorial dos cargos publicados', 'F11-COURSE-CONTRACT': 'Contrato curso/nível/organização (#86) em QA', 'F11-GRC-EDITORIAL': 'Revisão editorial humana de GRC',
    'F12-RELEASE-SOURCE': 'Código Android de release sem depuração nem segredos', 'F12-SIGNED-BUILD': 'APK/AAB com assinatura comercial', 'F12-PHYSICAL-QA': 'QA em dispositivo físico',
    'F13-LEGAL-PAGES': 'Termos, privacidade e reembolsos publicados', 'F13-LEGAL-REVIEW': 'Revisão jurídica das políticas', 'F13-TAX-REVIEW': 'Revisão fiscal/CFDI com contador',
    'F14-UNIT-SUITE': 'Suíte unitária completa da branch', 'F14-E2E-ENTERPRISE': 'E2E empresariais completos (35/35)', 'F14-STRIPE-TEST': 'Cobrança e webhook no Stripe Test',
    'F14-ROLLBACK-DRILL': 'Simulação de rollback do produto', 'F14-OWNER-AUTHORIZATION': 'Autorização expressa do proprietário'
  }
};

const fr: LaunchCopy = {
  module: 'Plateforme et lancement', moduleDesc: 'Portes de sortie F10–F14 vérifiées par SHA.', badge: 'F10–F14', title: 'Plateforme et lancement',
  intro: 'État des portes obligatoires pour le SHA déployé. Seules les preuves de ce SHA exact comptent ; GitHub Actions (#85) est facultatif et exclu du pourcentage.',
  back: 'Retour au centre interne', sha: 'SHA évalué', unknownSha: 'SHA indisponible dans cet environnement', decision: 'Décision', go: 'GO', noGo: 'NO-GO',
  mandatory: 'portes obligatoires validées', optional: 'Facultatif',
  evidenceLocal: 'Preuves chargées depuis le runner local pour ce SHA.',
  evidenceServer: 'Preuves lues depuis le registre serveur (Supabase) pour ce SHA.',
  evidenceUnavailable: 'Le registre de preuves du serveur est illisible : par sécurité toutes les portes apparaissent en attente.',
  evidenceNone: 'Aucune preuve pour ce SHA sur le serveur : toutes les portes apparaissent en attente. Produisez-les avec le runner local et publiez-les avec --publish.',
  command: 'Commande', reason: 'Motif',
  caution: 'Un GO est une condition pour entrer dans la zone d’atterrissage (PR #76), pas une autorisation de déploiement. Cette vue est en lecture seule.',
  kind: {local: 'Local', qa: 'QA', human: 'Revue humaine', owner: 'Propriétaire'},
  state: {pass: 'Validée', fail: 'Échouée', blocked: 'Bloquée', pending: 'En attente', stale: 'Autre SHA', invalid: 'Invalide'},
  fronts: {F10: 'Infrastructure', F11: 'Académie et GRC', F12: 'Android et mobile', F13: 'Juridique et commercial', F14: 'QA et lancement'},
  gates: {
    'F10-CLEAN-TREE': 'Checkout propre au SHA exact', 'F10-DEPENDENCY-AUDIT': 'npm audit sans vulnérabilité élevée', 'F10-TYPECHECK': 'TypeScript sans erreur',
    'F10-BUILD': 'Next build au SHA', 'F10-PLATFORM-CONFIG': 'En-têtes de sécurité et exclusion des previews', 'F10-GITHUB-ACTIONS': 'GitHub Actions CI (après les premiers clients)',
    'F11-CURRICULUM-AUDIT': 'Audit éditorial des postes publiés', 'F11-COURSE-CONTRACT': 'Contrat cours/niveau/organisation (#86) en QA', 'F11-GRC-EDITORIAL': 'Revue éditoriale humaine GRC',
    'F12-RELEASE-SOURCE': 'Source Android release sans débogage ni secrets', 'F12-SIGNED-BUILD': 'APK/AAB à signature commerciale', 'F12-PHYSICAL-QA': 'QA sur appareil physique',
    'F13-LEGAL-PAGES': 'Conditions, confidentialité et remboursements publiés', 'F13-LEGAL-REVIEW': 'Revue juridique des politiques', 'F13-TAX-REVIEW': 'Revue fiscale/CFDI avec un comptable',
    'F14-UNIT-SUITE': 'Suite unitaire complète de la branche', 'F14-E2E-ENTERPRISE': 'Scénarios E2E entreprise complets (35/35)', 'F14-STRIPE-TEST': 'Paiement et webhook en Stripe Test',
    'F14-ROLLBACK-DRILL': 'Exercice de rollback du produit', 'F14-OWNER-AUTHORIZATION': 'Autorisation expresse du propriétaire'
  }
};

const copy = {es, en, pt, fr};
export function launchCopy(locale: string): LaunchCopy {return copy[(locale in copy ? locale : 'es') as keyof typeof copy];}
