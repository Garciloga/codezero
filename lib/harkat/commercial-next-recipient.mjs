/** Select from the consent-verified audience only; never infer identities or emails. */
export function nextCommercialRecipient(eligible,accounts,reservedEmails=[]){
 const stages=new Map(accounts.map(a=>[a.id,a.stage]));
 const used=new Set(reservedEmails.map(e=>e.trim().toLowerCase()));
 return eligible.filter(r=>!['won','lost','on_hold','nurture'].includes(stages.get(r.account_id))
  &&stages.has(r.account_id)&&!used.has(r.email.trim().toLowerCase()))
  .sort((a,b)=>a.email.localeCompare(b.email)||a.account_id.localeCompare(b.account_id))[0]??null;
}
