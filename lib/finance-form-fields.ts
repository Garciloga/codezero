/** Strict singleton form inputs avoid ambiguous financial requests and parameter smuggling. */
export type FinanceAction='entry'|'create'|'payment';
const requiredKeys:Record<FinanceAction,readonly string[]>={
 entry:['operation_date','description','kind','amount_net','iva_rate','retention_code','iva_creditable','request_key'],
 create:['action','direction','counterparty','description','amount_total','due_date','request_key'],
 payment:['action','obligation_id','amount','paid_on','request_key'],
};
/** Optional checkbox can be absent; no input may be supplied more than once. */
export function validFinanceFormFields(form:FormData,action:FinanceAction):boolean{
 const allowed=new Set(requiredKeys[action]);
 for(const key of form.keys()){
  if(!allowed.has(key)||form.getAll(key).length!==1)return false;
 }
 return true;
}
