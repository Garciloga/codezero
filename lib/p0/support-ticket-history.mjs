/** P0: presentation must never fabricate a ticket's historical plan. */
const label=value=>typeof value==='string'&&value.trim()?value.trim():null;
export function supportTicketPlanHistory({historyEnabled,historyError=false,planAtCreation=null,currentPlan=null}){
 return Object.freeze({
  currentLabel:label(currentPlan)??'No disponible',
  historicalLabel:historyEnabled===true
   ?historyError?'No disponible':label(planAtCreation)??'Sin registro histórico (ticket anterior)'
   :null
 });
}
