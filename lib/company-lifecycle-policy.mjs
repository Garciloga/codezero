export function renewalProjection({current,pending,occupied=0,minimum=5,plan,taxBasisPoints=null}){
 for(const n of [current,pending,occupied,minimum])if(!Number.isSafeInteger(n)||n<0)throw Error('INVALID_SEATS');
 const next=Math.max(Math.min(minimum,current),current-pending,occupied),unit={starter:24900,pro:69900}[plan]??null;
 const amount=seats=>{if(unit===null)return {base:null,tax:null,total:null};const base=seats*unit,tax=Number.isInteger(taxBasisPoints)&&taxBasisPoints>=0&&taxBasisPoints<=10000?Math.round(base*taxBasisPoints/10000):null;return {base,tax,total:tax===null?null:base+tax}};
 return {current,next,pending,minimumHeld:next>current-pending,currentAmount:amount(current),nextAmount:amount(next)};
}
export function validDepartureDate(iso,zone,now=Date.now()){
 if(typeof iso!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(iso))return false;
 try{new Intl.DateTimeFormat('en',{timeZone:zone}).format();}catch{return false;}
 const value=Date.parse(iso);return Number.isFinite(value)&&value>=now-300000&&value<=now+366*86400000;
}
