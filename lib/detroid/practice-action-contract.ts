/** Small client contract; the scenario's selection rules and narrative stay server-side. */
export function validPracticeActions(value:unknown,decisions:unknown):boolean{
 if(!Array.isArray(value)||value.length>3||!Array.isArray(decisions))return false;
 const ids=new Set<string>();
 return value.every(action=>{
  if(!action||typeof action!=='object'||Array.isArray(action)||typeof action.id!=='string'||!['scope','value','recovery','verification'].includes(action.id)||ids.has(action.id))return false;
  ids.add(action.id);
  return action.kind==='compare_alternative'&&action.status==='suggested'&&action.grantsIndependentEvidence===false
   &&Number.isSafeInteger(action.sourceSequence)&&action.sourceSequence>0&&typeof action.sourceNode==='string'
   &&['title','reason','objective','closure'].every(key=>typeof action[key]==='string'&&action[key].trim().length>0)
   &&decisions.some(node=>node?.id===action.sourceNode&&node.decision?.sequence===action.sourceSequence);
 });
}
