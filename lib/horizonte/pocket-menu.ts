/** Textos del menú superior de Pocket y del cierre de sesión. */
const COPY={
 es:{brand:'Ir a Garciloga Pocket',nav:'Navegación Pocket',home:'Inicio',day:'Mi jornada',modules:'Módulos',profile:'Perfil',signOut:'Cerrar sesión',confirmLabel:'Confirmar cierre de sesión',confirm:'¿Quieres cerrar tu sesión?',yes:'Sí, salir',cancel:'Cancelar',notices:'Avisos',unread:'sin leer',unavailable:'Avisos no disponibles',none:'No hay avisos sin leer.',all:'Ver todos los avisos'},
 en:{brand:'Go to Garciloga Pocket',nav:'Pocket navigation',home:'Home',day:'My day',modules:'Modules',profile:'Profile',signOut:'Sign out',confirmLabel:'Confirm sign out',confirm:'Do you want to sign out?',yes:'Yes, sign out',cancel:'Cancel',notices:'Notices',unread:'unread',unavailable:'Notices unavailable',none:'No unread notices.',all:'View all notices'},
 pt:{brand:'Ir para Garciloga Pocket',nav:'Navegação Pocket',home:'Início',day:'Meu dia',modules:'Módulos',profile:'Perfil',signOut:'Sair',confirmLabel:'Confirmar saída',confirm:'Quer encerrar sua sessão?',yes:'Sim, sair',cancel:'Cancelar',notices:'Avisos',unread:'não lidos',unavailable:'Avisos indisponíveis',none:'Não há avisos não lidos.',all:'Ver todos os avisos'},
 fr:{brand:'Aller à Garciloga Pocket',nav:'Navigation Pocket',home:'Accueil',day:'Ma journée',modules:'Modules',profile:'Profil',signOut:'Se déconnecter',confirmLabel:'Confirmer la déconnexion',confirm:'Voulez-vous vous déconnecter ?',yes:'Oui, me déconnecter',cancel:'Annuler',notices:'Avis',unread:'non lus',unavailable:'Avis indisponibles',none:'Aucun avis non lu.',all:'Voir tous les avis'},
} as const;
export type PocketMenuCopy=Record<keyof typeof COPY['es'],string>;
export const pocketMenuCopy=(locale:string):PocketMenuCopy=>COPY[locale as keyof typeof COPY]??COPY.es;
