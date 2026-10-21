/** Decode the atomic, late-stage permission to contact an external mail provider. */
export function notificationProviderBeginDisposition(result){
 switch(result){
  case 'started':return 'send';
  case 'ineligible':return 'suppress';
  case 'stale_claim':return 'skip';
  default:return 'uncertain';
 }
}
