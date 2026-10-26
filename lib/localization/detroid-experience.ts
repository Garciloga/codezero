import type {Locale} from './shared';
export type ExperienceCopy={campaign:string;navigation:string;connection:string;offline:string;checking:string};
const copy:Record<Locale,ExperienceCopy>={
 es:{campaign:'Campaña activa',navigation:'Accesos del intento',connection:'Red disponible. El guardado requiere confirmación del servidor.',offline:'Sin conexión. No se guarda sin conexión; conserva esta pestaña y reintenta al recuperar la red.',checking:'Comprobando conexión…'},
 en:{campaign:'Active campaign',navigation:'Attempt shortcuts',connection:'Network available. Saving requires server confirmation.',offline:'Offline. Offline saving is unavailable; keep this tab open and retry when the network returns.',checking:'Checking connection…'},
 pt:{campaign:'Campanha ativa',navigation:'Atalhos da tentativa',connection:'Rede disponível. Salvar requer confirmação do servidor.',offline:'Sem conexão. Não há salvamento offline; mantenha esta aba aberta e tente novamente quando a rede voltar.',checking:'Verificando conexão…'},
 fr:{campaign:'Campagne active',navigation:'Raccourcis de la tentative',connection:'Réseau disponible. L’enregistrement nécessite une confirmation du serveur.',offline:'Hors connexion. Aucun enregistrement hors ligne ; gardez cet onglet ouvert et réessayez au retour du réseau.',checking:'Vérification de la connexion…'},
};
export function detroidExperienceCopy(locale:Locale):ExperienceCopy{return copy[locale];}
