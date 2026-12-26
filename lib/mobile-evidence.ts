/**
 * PR #220 · M3/M12 Entrega formal de evidencia desde el móvil. Contrato puro: activación, tipos
 * permitidos detectados por firma de bytes (nunca por el nombre o el MIME declarado) y límites.
 * Adjuntar evidencia no aprueba la actividad: la revisión humana existente decide.
 */
export const mobileEvidenceEnabled=(env:Record<string,string|undefined>=process.env)=>env.GARCILOGA_MOBILE_EVIDENCE==="1";
export const MOBILE_EVIDENCE_BUCKET="academic-mobile-evidence";
export const MAX_PHOTO_BYTES=8*1024*1024;
export const MAX_MEDIA_BYTES=25*1024*1024;
export const MAX_EVIDENCE_PER_SUBMISSION=5;
export const EVIDENCE_RETENTION_DAYS=365;
export type EvidenceKind="photo"|"audio"|"video";
export type StoredMime="image/webp"|"audio/webm"|"audio/mp4"|"audio/ogg"|"video/webm"|"video/mp4";
export const EXTENSION:Record<StoredMime,string>={"image/webp":"webp","audio/webm":"webm","audio/mp4":"m4a","audio/ogg":"ogg","video/webm":"webm","video/mp4":"mp4"};
export const isEvidenceKind=(v:unknown):v is EvidenceKind=>v==="photo"||v==="audio"||v==="video";

const starts=(b:Uint8Array,sig:number[],at=0)=>sig.every((x,i)=>b[at+i]===x);
/** Container detected from magic bytes. Returns null for anything not explicitly supported. */
export function sniffContainer(b:Uint8Array):"jpeg"|"png"|"webp"|"webm"|"mp4"|"ogg"|null{
 if(b.length<12)return null;
 if(starts(b,[0xff,0xd8,0xff]))return "jpeg";
 if(starts(b,[0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]))return "png";
 if(starts(b,[0x52,0x49,0x46,0x46])&&starts(b,[0x57,0x45,0x42,0x50],8))return "webp";
 if(starts(b,[0x1a,0x45,0xdf,0xa3]))return "webm";
 if(starts(b,[0x66,0x74,0x79,0x70],4))return "mp4";
 if(starts(b,[0x4f,0x67,0x67,0x53]))return "ogg";
 return null;
}
/** Kind + detected container → stored MIME, or an error code. Photos are always re-encoded to WebP. */
export function evidenceMime(kind:EvidenceKind,bytes:Uint8Array):{mime:StoredMime}|{error:string}{
 const c=sniffContainer(bytes);
 if(!bytes.length)return {error:"EMPTY_FILE"};
 if(kind==="photo"){
  if(bytes.length>MAX_PHOTO_BYTES)return {error:"FILE_TOO_LARGE"};
  return c==="jpeg"||c==="png"||c==="webp"?{mime:"image/webp"}:{error:"UNSUPPORTED_FILE"};
 }
 if(bytes.length>MAX_MEDIA_BYTES)return {error:"FILE_TOO_LARGE"};
 if(kind==="audio")return c==="webm"?{mime:"audio/webm"}:c==="mp4"?{mime:"audio/mp4"}:c==="ogg"?{mime:"audio/ogg"}:{error:"UNSUPPORTED_FILE"};
 return c==="webm"?{mime:"video/webm"}:c==="mp4"?{mime:"video/mp4"}:{error:"UNSUPPORTED_FILE"};
}
export const validNote=(v:unknown)=>v===null||v===undefined||(typeof v==="string"&&v.length<=500);
