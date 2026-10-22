/**
 * Bloque 5 · 5.4 · Contrato de la API de empresa v1. Puro: formato de llave, hash, alcances, ids de
 * solicitud y forma de respuesta. Solo lectura; la escritura y los proveedores externos no se activan.
 */
import {createHash,randomBytes} from 'node:crypto';
export const API_VERSION='v1';
export const API_SCOPES=Object.freeze({'progress.read':'Avance de aprendizaje por persona','assignments.read':'Asignaciones y plazos'});
export const apiEnabled=(env=process.env)=>env.GARCILOGA_PUBLIC_API==='1';
const KEY=/^gk_([a-z0-9]{8})_([A-Za-z0-9_-]{43})$/;
export function newApiKey(){
 const prefix='gk_'+randomBytes(6).toString('base64url').toLowerCase().replace(/[^a-z0-9]/g,'').padEnd(8,'0').slice(0,8);
 const secret=randomBytes(32).toString('base64url');
 const key=prefix+'_'+secret;
 return {key,prefix,hash:hashApiKey(key)};
}
export const hashApiKey=key=>createHash('sha256').update(String(key)).digest('hex');
/** Bearer token from the Authorization header; anything malformed is rejected before any DB call. */
export function bearerKey(header){
 const m=typeof header==='string'?header.match(/^Bearer\s+(\S+)$/):null;
 return m&&KEY.test(m[1])?m[1]:null;
}
export function validScopes(list){
 const s=[...new Set(Array.isArray(list)?list:[])];
 return s.length>=1&&s.every(x=>Object.hasOwn(API_SCOPES,x))?s:null;
}
/** Client-supplied request id for tracing; echoed back, never trusted for anything else. */
export function requestId(header){return typeof header==='string'&&/^[A-Za-z0-9._:-]{8,80}$/.test(header)?header:null;}
export function envelope(data,{requestId:id,nextCursor=null}={}){return {version:API_VERSION,request_id:id??null,data,next_cursor:nextCursor};}
