import test from 'node:test';
import assert from 'node:assert/strict';
import {validFinanceFormFields} from '../lib/finance-form-fields.ts';
const defaults={entry:{operation_date:'2026-10-15',description:'Entry',kind:'income',amount_net:'100',iva_rate:'0.16',retention_code:'none',request_key:'test'},
create:{action:'create',direction:'receivable',counterparty:'Client',description:'Invoice',amount_total:'100',due_date:'2026-10-16',request_key:'test'},
payment:{action:'payment',obligation_id:'test',amount:'1',paid_on:'2026-10-16',request_key:'test'}};
for(const action of ['entry','create','payment']){
 test(action+' allows singleton inputs and rejects duplicates, extra fields and repeated keys',()=>{
  const form=new FormData();
  for(const [name,value] of Object.entries(defaults[action]))form.append(name,value);
  assert.equal(validFinanceFormFields(form,action),true);
  form.append('request_key','malicious-second-key');
  assert.equal(validFinanceFormFields(form,action),false);
  form.delete('request_key');form.set('request_key','test');form.append('admin_override','1');
  assert.equal(validFinanceFormFields(form,action),false);
  form.delete('admin_override');
  if(action!=='entry'){form.append('action',action);assert.equal(validFinanceFormFields(form,action),false);}
 });
}
