/** Internal operations only. Amounts in integer cents; USD FX is a documented estimate. */
export type FinopsCycle='monthly'|'quarterly'|'annual'|'once'|'usage';
export type FinopsContract={id:string;legal_entity:string;provider:string;service:string;category:'required'|'optional'|'growth';state:'suggested'|'active'|'suspended'|'cancelled';currency:'MXN'|'USD';amount_cents:number;cycle:FinopsCycle;next_due:string|null;fx_mxn:number|null;portal_url:string|null;approval_reference:string|null;version:number};
export const dateOk=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
export const uuidOk=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
export function cents(s:string){if(!/^\d{1,8}(\.\d{1,2})?$/.test(s))throw Error('INVALID_AMOUNT');const [a,b='']=s.split('.');return Number(a)*100+Number(b.padEnd(2,'0'));}
export function safePortal(s:string){if(!s)return null;const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password||u.port||!u.hostname.includes('.')||u.hostname.endsWith('.local')||u.hostname.endsWith('.internal')||/^[\d.]+$/.test(u.hostname)||u.hostname.includes(':')||s.length>500)throw Error('INVALID_PORTAL');return u.href;}
export function parseContract(form:FormData){
 const text=(k:string)=>String(form.get(k)??'').trim();const currency=text('currency'),cycle=text('cycle'),state=text('state'),category=text('category');
 const legal_entity=text('legal_entity'),provider=text('provider'),service=text('service'),next_due=text('next_due')||null,approval_reference=text('approval_reference')||null;
 if(!['MXN','USD'].includes(currency)||!['monthly','quarterly','annual','once','usage'].includes(cycle)||!['suggested','active','suspended','cancelled'].includes(state)||!['required','optional','growth'].includes(category)||[legal_entity,provider,service].some(s=>s.length<2||s.length>140)||next_due&&!dateOk(next_due)||approval_reference&&approval_reference.length>240)throw Error('INVALID_CONTRACT');
 const amount_cents=cents(text('amount'));const fxText=text('fx_mxn');const fx_mxn=currency==='MXN'?1:fxText?Number(fxText):null;
 if(fxText&&!/^\d{1,3}(\.\d{1,6})?$/.test(fxText)||fx_mxn!==null&&(!Number.isFinite(fx_mxn)||fx_mxn<=0||fx_mxn>1000))throw Error('INVALID_FX');
 if(state==='active'&&(!approval_reference||form.get('confirmed')!=='1'))throw Error('CONTRACT_CONFIRMATION_REQUIRED');
 return {legal_entity,provider,service,category,state,currency,amount_cents,cycle,next_due,fx_mxn,portal_url:safePortal(text('portal_url')),approval_reference};
}
const day=(s:string)=>Date.parse(s+'T12:00:00Z');
export function occurrence(anchor:string,months:number){const [y,m,d]=anchor.split('-').map(Number),last=new Date(Date.UTC(y,m-1+months+1,0)).getUTCDate();return new Date(Date.UTC(y,m-1+months,Math.min(d,last))).toISOString().slice(0,10);}
export function finopsSummary(rows:FinopsContract[],today:string){
 if(!dateOk(today))throw Error('INVALID_DATE');
 let monthly=0,unknownFX=0;const alerts:{key:string;contract:FinopsContract;days:number;threshold:number}[]=[];
 const active=rows.filter(r=>r.state==='active'),horizons=[30,60,90].map(days=>({days,cents:0,unknown:0}));
 for(const r of active){
  const converted=r.currency==='MXN'?r.amount_cents:r.fx_mxn?Math.round(r.amount_cents*r.fx_mxn):null;
  if(converted===null)unknownFX++;
  const divisor=r.cycle==='monthly'?1:r.cycle==='quarterly'?3:r.cycle==='annual'?12:null;
  if(divisor&&converted!==null)monthly+=converted/divisor;
  if(!r.next_due)continue;
  const dueDays=Math.round((day(r.next_due)-day(today))/86400000);
  if(dueDays<=30){const threshold=dueDays<0?0:[1,7,14,30].find(n=>dueDays<=n)!;alerts.push({key:`${r.id}:${r.next_due}:${threshold}`,contract:r,days:dueDays,threshold});}
  const step=r.cycle==='monthly'?1:r.cycle==='quarterly'?3:r.cycle==='annual'?12:null;
  const monthDistance=(Number(today.slice(0,4))-Number(r.next_due.slice(0,4)))*12+Number(today.slice(5,7))-Number(r.next_due.slice(5,7));
  const first=step?Math.max(0,Math.floor(monthDistance/step)-1):0;
  for(const h of horizons){for(let offset=0;offset<6;offset++){const n=first+offset;
   if(n&&!step)break;const due=occurrence(r.next_due,n*(step??0)),delta=(day(due)-day(today))/86400000;
   if(delta>h.days)break;if(delta<0)continue;
   if(converted===null)h.unknown++;else h.cents+=converted;
  }}
 }
 return {monthlyEquivalentCents:Math.round(monthly),annualEquivalentCents:Math.round(monthly*12),unknownFX,activeCount:active.length,suggestedCount:rows.filter(r=>r.state==='suggested').length,unknownDates:active.filter(r=>!r.next_due).length,variableCount:active.filter(r=>r.cycle==='usage').length,alerts:alerts.sort((a,b)=>a.days-b.days),horizons};
}
export function csvCell(value:unknown){let s=String(value??'');if(/^[\s]*[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
