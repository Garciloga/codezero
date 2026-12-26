// Pre-flight check for the next Nara message, before adding it to the conversation log.
// Diagnostic text never gets sent to a remote classifier. Warnings do not echo secrets.
// This conservative local check cannot guarantee detection of every sensitive value.
import {inspectNaraSensitiveDetails} from './nara-privacy-check.mjs';

const EMPTY=Object.freeze({allowed:false,warning:null});
const SAFE=Object.freeze({allowed:true,warning:null});
const INVALID=Object.freeze({allowed:false,warning:'Revisa el tamaño de tu mensaje antes de enviarlo.'});
const SENSITIVE=Object.freeze({allowed:false,warning:'Este mensaje podría contener una contraseña, código, clave o dato de pago. Corrígelo antes de enviarlo a la conversación.'});

export function assessNaraInput(value){
  if(typeof value!=='string')return INVALID;
  const text=value.trim();
  if(!text)return EMPTY;
  if(text.length>280)return INVALID;
  return inspectNaraSensitiveDetails([text]).length>0?SENSITIVE:SAFE;
}
