// Classifies scanned or typed codes. A label only identifies a record; access is always checked by the server.
import {parseAssetLabel} from "./asset-label.mjs";
function classifyScan(raw,organizationId){
 const text=typeof raw==="string"?raw.trim():"";
 if(!text||text.length>200)return {type:"invalid",message:"Código vacío o demasiado largo."};
 if(/^GRC-INV:/i.test(text)){
  try{return {type:"asset",assetId:parseAssetLabel(text,organizationId).assetId}}
  catch{return {type:"invalid",message:"La etiqueta pertenece a otra organización o no es válida."}}
 }
 if(/^[a-z][a-z0-9+.-]*:\/\//i.test(text))return {type:"invalid",message:"Este código es un enlace externo; Garciloga no lo abre."};
 if(/[\u0000-\u001f]/.test(text))return {type:"invalid",message:"Código con caracteres no válidos."};
 return {type:"search",term:text.slice(0,100)};
}
export {classifyScan};
