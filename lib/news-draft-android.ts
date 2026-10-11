export type AndroidNewsLocale = 'es' | 'en' | 'pt' | 'fr';

/**
 * Owner-only marketing draft. NEVER import into the public RELEASE_NOTES
 * without an explicit editorial approval, tested download and release QA.
 */
export const ANDROID_NEWS_DRAFT = {
  id: '2026-10-11-android-beta-v101',
  date: '2026-10-11',
  editorialStatus: 'draft' as const,
  distributionStatus: 'private-beta' as const,
  androidVersion: '1.0.1',
  sourceVersion: '1.0.2',
  artifactName: 'Garciloga-Android-v1.0.1-debug.apk',
  artifactBytes: 875884,
  sha256: 'aab5e5330ac07d5b4eacfd8f7f46ff30905efca043386b0bcb24539ceeba5d1f',
  downloadUrl: null as string | null,
  languages: {
    es: {
      label: 'Borrador privado · Para revisión',
      category: 'Android · Beta de prueba',
      title: 'Garciloga también se puede probar desde Android',
      lead: 'La formación para el trabajo real también puede acompañarte en el celular. Ya existe un APK de prueba de Garciloga para Android, preparado para instalarse manualmente.',
      featureTitle: '¿Qué puedes hacer?',
      featureText: 'Acceder a la experiencia de Garciloga desde el teléfono, explorar los programas disponibles y continuar usando las actividades habilitadas para tu cuenta. La aplicación utiliza la web oficial y requiere conexión a Internet.',
      testingTitle: 'Versión de prueba y alcance',
      testingText: 'La descarga verificada corresponde a la versión 1.0.1 (APK debug). El propietario confirmó que la instaló y la utilizó. La versión 1.0.2 existe en código fuente, pero aún no hay un APK 1.0.2 comprobado.',
      limitsTitle: 'Antes de instalar',
      limitsText: 'Es una beta para pruebas y no está publicada en Google Play. Continúan pendientes las validaciones de seguridad, accesibilidad, inicio de sesión, permisos y distribución comercial. Los cursos marcados como Coming soon siguen sin estar disponibles. iOS no está disponible.',
      downloadPending: 'Descarga pública pendiente de validación',
      downloadNote: 'El archivo de prueba está guardado en la Biblioteca del propietario. No hay un enlace público permanente y verificado para anunciar.',
      catalogueAction: 'Explorar las rutas actuales',
      closing: 'Garciloga — Aprende para el trabajo real. Crece hacia lo que sigue.'
    },
    en: {
      label: 'Private draft · For review',
      category: 'Android · Test beta',
      title: 'You can now try a Garciloga beta on Android',
      lead: 'Learning for the real world of work can travel with you. A trial Android APK of Garciloga is available for manual installation.',
      featureTitle: 'What can you do?',
      featureText: 'Access the Garciloga experience from your phone, browse available learning paths, and continue with activities enabled for your account. The app loads the official website and requires an internet connection.',
      testingTitle: 'Trial version and scope',
      testingText: 'The verified download is version 1.0.1 (debug APK). The owner confirms installing and using it. Version 1.0.2 exists as source code, but no verified 1.0.2 APK is available yet.',
      limitsTitle: 'Before installing',
      limitsText: 'This is a testing beta and is not published on Google Play. Security, accessibility, sign-in, permissions, and commercial distribution checks are pending. Coming soon courses are not available. iOS is not available.',
      downloadPending: 'Public download pending verification',
      downloadNote: 'The test package is saved in the owner’s Library. No verified permanent public download link has been approved.',
      catalogueAction: 'Explore current learning paths',
      closing: 'Garciloga — Learn for real work. Grow toward what comes next.'
    },
    pt: {
      label: 'Rascunho privado · Para revisão',
      category: 'Android · Beta de testes',
      title: 'Já é possível testar uma versão beta do Garciloga no Android',
      lead: 'A aprendizagem voltada ao trabalho real também pode acompanhar você no celular. Já existe um APK de teste do Garciloga para instalação manual.',
      featureTitle: 'O que é possível fazer?',
      featureText: 'Acessar o Garciloga pelo celular, explorar as trilhas disponíveis e continuar as atividades habilitadas para sua conta. O aplicativo utiliza o site oficial e precisa de internet.',
      testingTitle: 'Versão de teste e alcance',
      testingText: 'O arquivo verificado é a versão 1.0.1 (APK debug). O proprietário confirmou que instalou e utilizou o aplicativo. A versão 1.0.2 existe no código-fonte, mas ainda não há APK 1.0.2 verificado.',
      limitsTitle: 'Antes de instalar',
      limitsText: 'Esta é uma versão beta de testes, não publicada no Google Play. Ainda faltam verificações de segurança, acessibilidade, login, permissões e distribuição comercial. Os cursos Coming soon continuam indisponíveis. Não há versão para iOS.',
      downloadPending: 'Download público aguardando verificação',
      downloadNote: 'O APK de teste está salvo na Biblioteca do proprietário. Ainda não existe um link público permanente verificado.',
      catalogueAction: 'Explorar as trilhas atuais',
      closing: 'Garciloga — Aprenda para o trabalho real. Cresça rumo ao próximo passo.'
    },
    fr: {
      label: 'Brouillon privé · À valider',
      category: 'Android · Bêta de test',
      title: 'Une version bêta de Garciloga est testable sur Android',
      lead: 'La formation aux situations professionnelles peut aussi vous accompagner sur mobile. Un APK Android de test Garciloga existe pour une installation manuelle.',
      featureTitle: 'Que peut-on faire ?',
      featureText: 'Accéder à Garciloga depuis son téléphone, explorer les parcours disponibles et poursuivre les activités activées pour son compte. L’application utilise le site officiel et nécessite Internet.',
      testingTitle: 'Version de test et portée',
      testingText: 'Le fichier vérifié correspond à la version 1.0.1 (APK de débogage). Le propriétaire confirme l’avoir installé et utilisé. La version 1.0.2 existe dans le code source, mais aucun APK 1.0.2 vérifié n’est disponible.',
      limitsTitle: 'Avant l’installation',
      limitsText: 'Il s’agit d’une bêta de test, non publiée sur Google Play. Les vérifications de sécurité, d’accessibilité, de connexion, d’autorisations et de distribution commerciale restent à effectuer. Les cours Coming soon ne sont pas accessibles. iOS n’est pas disponible.',
      downloadPending: 'Téléchargement public en attente de vérification',
      downloadNote: 'Le fichier de test est conservé dans la bibliothèque du propriétaire. Aucun lien public permanent vérifié n’a encore été approuvé.',
      catalogueAction: 'Explorer les parcours actuels',
      closing: 'Garciloga — Apprenez pour le travail réel. Progressez vers la suite.'
    }
  }
} as const;
