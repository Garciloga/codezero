/** Scalar browser forms must have exactly one text value per submitted key. */
export function uniqueTextForm(form:FormData):boolean {
 const seen=new Set<string>();
 for(const [key,value] of form.entries()){
  if(seen.has(key)||typeof value!=='string')return false;
  seen.add(key);
 }
 return true;
}
