/** Reject HTTP parameter pollution before selecting a privileged training action.
 * Multiselect units and rubric/decision keys have dedicated validators.
 * This check prevents FormData.get() silently choosing the first conflicting value.
 */
const scalarFields=[
 'action','organization_id','activity','request_id','route','user_id','due_at',
 'position','version','draft','assistance','reevaluation_of'
] as const;
export function hasUnambiguousTrainingScalars(form:FormData):boolean {
 if(!form || typeof form.getAll!=='function')return false;
 for(const key of scalarFields) {
  const values=form.getAll(key);
  if(values.length>1 || values.some(value=>typeof value!=='string'))return false;
 }
 const actions=form.getAll('action');
 if(actions.length!==1 || typeof actions[0]!=='string')return false;
 const units=form.getAll('units');
 if(units.some(value=>typeof value!=='string'))return false;
 return true;
}
