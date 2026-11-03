import {FORBIDDEN_ORIGINS,LEGAL_BASES,SOURCE_KINDS,type AuthorizedSource} from './model.ts';
export type SourceInput={kind:string;name:string;origin:string;legal_basis:string;evidence:string;owner:string;expires_at:string};
/** Registro de fuentes: solo se aceptan listas autorizadas con base legal y evidencia; nunca scraping. */
export function validateSource(input:SourceInput,now=new Date()):{ok:true;source:Omit<AuthorizedSource,'id'|'approved'>}|{ok:false;error:string}{
 const origin=String(input.origin??'').trim().toLowerCase();
 if(!SOURCE_KINDS.includes(input.kind as never))return {ok:false,error:'SOURCE_KIND'};
 if(FORBIDDEN_ORIGINS.some(f=>origin.includes(f)))return {ok:false,error:'FORBIDDEN_ORIGIN'};
 if(!LEGAL_BASES.includes(input.legal_basis as never))return {ok:false,error:'LEGAL_BASIS'};
 if(String(input.evidence??'').trim().length<8)return {ok:false,error:'EVIDENCE'};
 const name=String(input.name??'').trim();if(name.length<2||name.length>160)return {ok:false,error:'NAME'};
 if(!input.owner)return {ok:false,error:'OWNER'};
 const exp=Date.parse(input.expires_at);if(Number.isNaN(exp)||exp<=now.getTime())return {ok:false,error:'EXPIRES'};
 return {ok:true,source:{kind:input.kind as AuthorizedSource['kind'],name,origin,legal_basis:input.legal_basis as AuthorizedSource['legal_basis'],evidence:input.evidence.trim().slice(0,500),owner:input.owner,expires_at:new Date(exp).toISOString()}};
}
export function sourceUsable(s:AuthorizedSource,now=new Date()){return s.approved&&Date.parse(s.expires_at)>now.getTime()&&!FORBIDDEN_ORIGINS.some(f=>s.origin.includes(f));}
