export function renewalProjection({current,pending,occupied=0,minimum=5,plan,taxBasisPoints=null,currency='mxn'}){
 for(const n of [current,pending,occupied,minimum])if(!Number.isSafeInteger(n)||n<0)throw Error('INVALID_SEATS');
 const next=Math.max(Math.min(minimum,current),current-pending,occupied),unit=(currency==='mxn'?{starter:24900,pro:69900}:currency==='usd'?{starter:1270,pro:3566}:{})[plan]??null;
 const amount=seats=>{if(unit===null)return {base:null,tax:null,total:null};const base=seats*unit,tax=Number.isInteger(taxBasisPoints)&&taxBasisPoints>=0&&taxBasisPoints<=10000?Math.round(base*taxBasisPoints/10000):null;return {base,tax,total:tax===null?null:base+tax}};
 return {current,next,pending,minimumHeld:next>current-pending,currentAmount:amount(current),nextAmount:amount(next)};
}
export function validDepartureDate(iso,zone,now=Date.now()){
 if(typeof iso!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(iso))return false;
 try{new Intl.DateTimeFormat('en',{timeZone:zone}).format();}catch{return false;}
 const value=Date.parse(iso);return Number.isFinite(value)&&value>=now-300000&&value<=now+366*86400000;
}
/** A previous paid invoice or a proration line cannot confirm a renewal reduction. */
export function paidCycleSeatInvoice(invoice,item,subscription){
 if(!invoice||invoice.status!=='paid'||invoice.billing_reason!=='subscription_cycle'||invoice.lines?.has_more||!Array.isArray(invoice.lines?.data))return false;
 return invoice.lines.data.some(line=>{
  const parent=line.parent?.subscription_item_details,price=line.pricing?.price_details?.price;
  return parent&&!parent.proration&&parent.subscription===subscription&&parent.subscription_item===item.id&&line.quantity===item.quantity&&line.period?.start===item.current_period_start&&line.period?.end===item.current_period_end&&(typeof price==='string'?price:price?.id)===item.price.id;
 });
}
