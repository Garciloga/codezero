import {periodBounds} from './engine.mjs';
export class BIQueryError extends Error{
 constructor(code){super(code);this.code=code;this.status=400;}
}
/** Pure date and filter validation; runtime uses UTC, tests inject a fixed now. */
export function parseBIQuery(search,now=new Date()){
 if(!search||typeof search!=='object'||Array.isArray(search))throw new BIQueryError('INVALID_QUERY');
 if(!(now instanceof Date)||!Number.isFinite(now.getTime()))throw new BIQueryError('INVALID_CLOCK');
 const day=value=>value.toISOString().slice(0,10);
 const single=(key,fallback)=>{
  const value=search[key];
  if(value===undefined)return fallback;
  if(typeof value!=='string'||value.length>64)throw new BIQueryError('INVALID_QUERY');
  return value;
 };
 const segment=single('segment','all'),mode=single('mode','simulated');
 // Live facts are produced once a UTC day is complete, so live defaults end yesterday.
 const end=now.getTime()-(mode==='live'?86400000:0);
 const from=single('from',day(new Date(end-29*86400000))),to=single('to',day(new Date(end)));
 try{periodBounds(from,to);}catch{throw new BIQueryError('INVALID_PERIOD');}
 if(!/^(all|[a-z0-9_-]{1,32})$/.test(segment))throw new BIQueryError('INVALID_SEGMENT');
 if(mode!=='simulated'&&mode!=='live')throw new BIQueryError('INVALID_SOURCE');
 return {from,to,segment,mode};
}
