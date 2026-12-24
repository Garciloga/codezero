import {COLUMN,type Row} from './clock-panel.ts';
/** Textos del marco de la app: acceso al perfil y aviso de medición opcional. */
export const SHELL_COPY:Readonly<Record<string,Row>>={
 'Mi perfil':['My profile','Meu perfil','Mon profil'],
 'Abrir mi perfil y ajustes':['Open my profile and settings','Abrir meu perfil e configurações','Ouvrir mon profil et mes paramètres'],
 'Herramientas de escritorio':['Desktop tools','Ferramentas do computador','Outils du bureau'],
 'Preferencias de medición opcional':['Optional measurement preferences','Preferências de medição opcional','Préférences de mesure facultative'],
 'Medición opcional de visitas':['Optional visit measurement','Medição opcional de visitas','Mesure facultative des visites'],
 'Utilizamos almacenamiento esencial para el funcionamiento y tus preferencias. La medición de visitas a ciertas páginas públicas es opcional y estará desactivada hasta que la aceptes. Esto no modifica los registros operativos necesarios de tu cuenta.':['We use essential storage for the app to work and to keep your preferences. Measuring visits to certain public pages is optional and stays off until you accept it. This doesn’t change the operational records your account needs.','Usamos armazenamento essencial para o funcionamento e suas preferências. A medição de visitas a certas páginas públicas é opcional e ficará desativada até você aceitá-la. Isso não altera os registros operacionais necessários da sua conta.','Nous utilisons un stockage essentiel au fonctionnement et à vos préférences. La mesure des visites sur certaines pages publiques est facultative et reste désactivée tant que vous ne l’acceptez pas. Cela ne modifie pas les enregistrements opérationnels nécessaires à votre compte.'],
 'Elección actual:':['Current choice:','Escolha atual:','Choix actuel :'],
 'Aceptada':['Accepted','Aceita','Acceptée'],
 'Rechazada':['Rejected','Recusada','Refusée'],
 'Sin elegir':['Not chosen','Sem escolha','Aucun choix'],
 'Rechazar medición opcional':['Reject optional measurement','Recusar medição opcional','Refuser la mesure facultative'],
 'Aceptar medición opcional':['Accept optional measurement','Aceitar medição opcional','Accepter la mesure facultative'],
};
export function shellText(locale:string):(value:string)=>string{
 const column=COLUMN[locale];
 return value=>column===undefined?value:SHELL_COPY[value]?.[column]??value;
}
