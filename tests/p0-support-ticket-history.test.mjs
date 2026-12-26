import test from 'node:test';
import assert from 'node:assert/strict';
import {supportTicketPlanHistory} from '../lib/p0/support-ticket-history.mjs';
test('plan at ticket creation never follows an upgraded current subscription',()=>{
 assert.deepEqual(supportTicketPlanHistory({historyEnabled:true,planAtCreation:'starter',currentPlan:'pro'}),{
  historicalLabel:'starter',currentLabel:'pro'
 });
});
test('missing historical snapshot is not reconstructed from a live plan',()=>{
 const x=supportTicketPlanHistory({historyEnabled:true,currentPlan:'pro'});
 assert.equal(x.currentLabel,'pro');
 assert.equal(x.historicalLabel,'Sin registro histórico (ticket anterior)');
});
test('history outages do not show misleading history or current plan',()=>{
 const x=supportTicketPlanHistory({historyEnabled:true,historyError:true,planAtCreation:'starter'});
 assert.equal(x.historicalLabel,'No disponible');
 const y=supportTicketPlanHistory({historyEnabled:false,currentPlan:null});
 assert.equal(y.historicalLabel,null);
 assert.equal(y.currentLabel,'No disponible');
});
