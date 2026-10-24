/** Receipt validation by content, not by the browser-declared type or extension. */
export const MAX_DOCUMENT_BYTES=5*1024*1024;
export type DocumentKind={kind:'cfdi_xml'|'pdf'|'image';mime:'application/pdf'|'application/xml'|'image/png'|'image/jpeg'|'image/webp'};
const starts=(b:Uint8Array,sig:number[],at=0)=>sig.every((v,i)=>b[at+i]===v);
export function sniffDocument(bytes:Uint8Array):DocumentKind|null{
 if(!bytes.length||bytes.length>MAX_DOCUMENT_BYTES)return null;
 if(starts(bytes,[0x25,0x50,0x44,0x46,0x2d]))return {kind:'pdf',mime:'application/pdf'};
 if(starts(bytes,[0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]))return {kind:'image',mime:'image/png'};
 if(starts(bytes,[0xff,0xd8,0xff]))return {kind:'image',mime:'image/jpeg'};
 if(starts(bytes,[0x52,0x49,0x46,0x46])&&starts(bytes,[0x57,0x45,0x42,0x50],8))return {kind:'image',mime:'image/webp'};
 // Non-fatal: a 4 KB cut may split a multibyte character; the full XML is decoded strictly by the parser.
 const text=new TextDecoder('utf-8').decode(bytes.subarray(0,Math.min(bytes.length,4096)));
 const head=text.replace(/^﻿/,'').trimStart();
 if((head.startsWith('<?xml')||head.startsWith('<'))&&/<(?:[\w-]+:)?Comprobante\b/.test(head)&&!/<!DOCTYPE|<!ENTITY/i.test(head))return {kind:'cfdi_xml',mime:'application/xml'};
 return null;
}
export function safeName(name:string){
 const clean=name.normalize('NFC').replace(/\.{2,}/g,'.').replace(/[\\/\u0000-\u001f\u007f"<>|:*?]+/g,'_').replace(/^\.+/,'').trim().slice(0,160);
 return clean||'comprobante';
}
export const TARGETS=['finops_invoice','finops_payment','finance_entry','finance_obligation','cfdi'] as const;
export type DocumentTarget=typeof TARGETS[number];
export const targetOk=(s:string):s is DocumentTarget=>(TARGETS as readonly string[]).includes(s);
