/**
 * Garciloga 360° · validación de archivos subidos (contrato puro). El tipo se decide por los bytes, nunca por
 * la extensión ni por el Content-Type del navegador. Los PDF con acciones activas se rechazan.
 */
export const ASSET_MAX_BYTES=4*1024*1024;
export type AssetKind="pdf"|"image";
export function sniffAsset(b:Uint8Array):AssetKind|null{
 const s=(i:number,t:string)=>[...t].every((c,j)=>b[i+j]===c.charCodeAt(0));
 if(b.length>=5&&s(0,"%PDF-"))return "pdf";
 if(b.length>=8&&b[0]===0x89&&s(1,"PNG"))return "image";
 if(b.length>=3&&b[0]===0xff&&b[1]===0xd8&&b[2]===0xff)return "image";
 if(b.length>=12&&s(0,"RIFF")&&s(8,"WEBP"))return "image";
 return null;
}
/** Marcadores PDF que ejecutan código, lanzan programas o incrustan archivos. */
const ACTIVE=/\/(JavaScript|JS|Launch|EmbeddedFile|RichMedia|XFA|AcroForm|SubmitForm|ImportData)\b/;
export function pdfIsSafe(b:Uint8Array){
 const text=new TextDecoder("latin1").decode(b);
 return text.includes("%%EOF")&&!ACTIVE.test(text)&&!/#[0-9a-f]{2}/i.test(text.match(/\/[A-Za-z#0-9]+/g)?.join("")??"");
}
export function assetName(raw:string){
 const n=raw.normalize("NFC").replace(/[\\/\u0000-\u001f<>:"|?*]/g,"").trim().slice(0,160);
 return n||"archivo";
}
