import test from 'node:test';import assert from 'node:assert/strict';import {loadTs} from './helpers/load-typescript.mjs';
const cc=loadTs('lib/command-center.ts');
test('metric ids are unique and each has definition, source and panel link',()=>{const ids=cc.METRICS.map(m=>m.id);assert.equal(new Set(ids).size,ids.length);for(const m of cc.METRICS){assert.ok(m.definition.length>20,m.id);assert.ok(m.sources.length,m.id);assert.match(m.href,/^\//);}});
test('freshness: no value is «sin datos», manual sources are not judged, stale beyond threshold',()=>{const now=new Date('2026-10-22T12:00:00Z'),d=cc.METRICS.find(m=>m.id==='stripe_net_30d');
 assert.equal(cc.freshness(d,{id:d.id,value:null,asOf:null},now),'no_data');assert.equal(cc.freshness(d,{id:d.id,value:0,asOf:'2026-10-22T00:00:00Z'},now),'fresh');assert.equal(cc.freshness(d,{id:d.id,value:0,asOf:'2026-10-20T00:00:00Z'},now),'stale');assert.equal(cc.freshness(d,{id:d.id,value:0,asOf:null},now),'stale');
 const manual=cc.METRICS.find(m=>m.id==='revenue_mtd');assert.equal(cc.freshness(manual,{id:'x',value:5,asOf:null},now),'not_applicable');});
test('month bounds use Mexico time: 1 Nov 04:00 UTC is still October',()=>{assert.equal(cc.monthBounds(new Date('2026-11-01T04:00:00Z')).ym,'2026-10');assert.deepEqual(cc.lastMonths(new Date('2026-02-15T12:00:00Z'),3),['2025-12','2026-01','2026-02']);});
test('ledger by month in integer cents, void entries ignored, out-of-range ignored',()=>{const r=cc.ledgerByMonth([{operation_date:'2026-10-02',kind:'income',amount_net:'100.10'},{operation_date:'2026-10-03',kind:'income',amount_net:0.2},{operation_date:'2026-10-03',kind:'expense',amount_net:'50',status:'void'},{operation_date:'2026-05-01',kind:'income',amount_net:9}],['2026-09','2026-10']);assert.deepEqual(r,[{month:'2026-09',income:0,expense:0},{month:'2026-10',income:10030,expense:0}]);});
test('Stripe totals: MXN only, payouts excluded, fees separate',()=>{const s=cc.stripeTotals([{type:'charge',reporting_category:'charge',amount:24900,fee:1104,net:23796,currency:'mxn'},{type:'refund',reporting_category:'refund',amount:-5000,fee:0,net:-5000,currency:'mxn'},{type:'payout',reporting_category:'payout',amount:-18796,fee:0,net:-18796,currency:'mxn'},{type:'charge',reporting_category:'charge',amount:1000,fee:50,net:950,currency:'usd'}]);assert.deepEqual(s,{net:18796,fees:1104,count:2});});
test('rates and formatting never turn missing data into zero',()=>{assert.equal(cc.rate(0,0),null);assert.equal(cc.rate(1,3),33.3);const m=cc.METRICS.find(x=>x.unit==='percent');assert.equal(cc.formatMetric(m,null),'Sin datos');assert.match(cc.formatMetric(cc.METRICS[0],123456),/1,235/);});
function fakeAdmin(tables,{fail=[]}={}){
 const build=(t)=>{const st={t,head:false,filters:[]};const q=new Proxy({},{get:(_,k)=>{
  if(k==='then')return (res)=>{if(fail.includes(t))return res({data:null,count:null,error:{message:'x'}});const rows=tables[t]??[];return res({data:st.head?null:rows,count:rows.length,error:null});};
  if(k==='select')return (_c,o)=>{st.head=!!o?.head;return q;};return ()=>q;}});return q;};
 return {from:build};
}
const {loadCommandCenter}=loadTs('lib/command-center-server.ts',{'./admin':{createAdminSupabase:()=>{throw Error('use injected')}}});
test('loader: each source isolated; a failing source shows «sin datos», others still load',async()=>{
 const admin=fakeAdmin({finance_entries:[{operation_date:'2026-10-05',kind:'income',amount_net:'1000.00',created_at:'2026-10-05T10:00:00Z'},{operation_date:'2026-10-06',kind:'expense',amount_net:'250.50',created_at:'2026-10-06T10:00:00Z'}],finops_contracts:[{id:'c',legal_entity:'G',provider:'Vercel',service:'Pro',category:'required',state:'active',currency:'USD',amount_cents:2000,cycle:'monthly',next_due:'2026-11-01',fx_mxn:18,version:1}],profiles:[{id:1},{id:2}]},{fail:['support_tickets']});
 const r=await loadCommandCenter(admin,new Date('2026-10-22T18:00:00Z'));
 assert.equal(r.values.get('revenue_mtd').value,100000);assert.equal(r.values.get('expenses_mtd').value,25050);assert.equal(r.values.get('margin_mtd').value,74950);assert.ok(r.errors.includes('support'));assert.equal(r.values.get('tickets_open').value,null);assert.equal(r.values.get('commitments_monthly').value,36000);assert.equal(r.values.get('users_active').value,2);
 assert.equal(r.values.get('stripe_net_30d').value,null,'no finished Stripe import → no data, not zero');});
