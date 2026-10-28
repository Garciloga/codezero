/** Convert server-supplied metric display names into the smallest safe React
 * prop. Only metrics present in the already authorized comparison may cross.
 * This is a presentation allowlist, never a replacement for server auth. */
const SAFE_KEY=/^[a-zA-Z0-9_-]{1,100}$/;
const FORBIDDEN=new Set(['__proto__','constructor','prototype']);
const INVALID_LABEL=/[\p{Cc}\p{Cf}<>]/u;
export function publicMetricNames(
  metrics:readonly {metric:string}[]|null,
  names:Readonly<Record<string,string>>|undefined,
):Readonly<Record<string,string>>|undefined{
 if(!metrics||!names||typeof names!=='object'||Array.isArray(names)||
   Object.getPrototypeOf(names)!==Object.prototype)return undefined;
 const entries:[string,string][]=[];
 const seen=new Set<string>();
 for(const row of metrics.slice(0,128)){
  const metric=row?.metric;
  if(typeof metric!=='string'||!SAFE_KEY.test(metric)||FORBIDDEN.has(metric)||
    seen.has(metric))continue;
  seen.add(metric);
  // Read only data fields. Avoid evaluating hostile getters on input objects.
  const descriptor=Object.getOwnPropertyDescriptor(names,metric);
  const value=descriptor?.value;
  if(typeof value!=='string'||value.trim().length===0||
    value.length>100||INVALID_LABEL.test(value))continue;
  entries.push([metric,value]);
 }
 return entries.length?Object.fromEntries(entries):undefined;
}
