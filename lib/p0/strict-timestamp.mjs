/** Require unambiguous RFC3339 seconds (with optional fractional precision) and timezone. */
const TIMESTAMP=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|([+-])(\d{2}):(\d{2}))$/;
export function isExplicitTimestamp(value){
 if(typeof value!=='string')return false;
 const m=TIMESTAMP.exec(value);
 if(!m)return false;
 const offset=m[7]==='Z'?0:(m[8]==='+'?1:-1)*(Number(m[9])*60+Number(m[10]));
 if(Math.abs(offset)>14*60)return false;
 const epoch=Date.parse(value);
 if(!Number.isFinite(epoch))return false;
 const local=new Date(epoch+offset*60000);
 // Date.parse sometimes normalizes impossible dates; never shift grant windows.
 return local.toISOString().slice(0,19)===value.slice(0,19);
}
