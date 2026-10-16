/** Reject parameter pollution in privileged enterprise forms before calling service-role RPCs.
 * Each current form control is a scalar, never a multi-select or a file upload.
 */
export function unambiguousCompanyManagementForm(form:FormData):boolean{
 if(!form || typeof form.entries!=='function')return false;
 const seen=new Set<string>();
 for(const [name,value] of form.entries()){
  if(!name || seen.has(name) || typeof value!=='string')return false;
  seen.add(name);
 }
 const actions=form.getAll('action');
 return actions.length===1 && typeof actions[0]==='string' && actions[0].length>0;
}
/** A date-only contract is valid THROUGH the specified Mexico City calendar day.
 * Avoid silently expiring it at midnight UTC at the beginning of that day.
 * Mexico City has used UTC-6 year round since 2022.
 */
export function mexicoCityContractExpiry(value:unknown):string|null{
 if(typeof value!=='string')return null;
 const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
 if(!match)return null;
 const [y,m,d]=match.slice(1).map(Number);
 if(y<2022 || y>9999 || m<1 || m>12 || d<1)return null;
 const leap=y%4===0 && (y%100!==0 || y%400===0);
 const days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
 if(d>days[m-1])return null;
 const instant=new Date(value+'T23:59:59.999-06:00');
 return Number.isFinite(instant.getTime())?instant.toISOString():null;
}
