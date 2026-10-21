/** BI-only presentation helpers; keep cents exact through BigInt division. */
export function formatMXNCents(value){
 if(!Number.isSafeInteger(value)||value<0)throw Error('INVALID_MONEY_CENTS');
 const cents=BigInt(value);
 const integral=cents/100n;
 const rest=(cents%100n).toString().padStart(2,'0');
 const grouped=new Intl.NumberFormat('es-MX',{maximumFractionDigits:0}).format(integral);
 return '$'+grouped+'.'+rest;
}
export function formatBIValue(value,key){
 if(value===null)return 'Sin datos';
 if(typeof value!=='number'||!Number.isFinite(value))throw Error('INVALID_DISPLAY_VALUE');
 if(key==='revenue_cents')return formatMXNCents(value);
 return new Intl.NumberFormat('es-MX',{maximumFractionDigits:1}).format(value);
}
