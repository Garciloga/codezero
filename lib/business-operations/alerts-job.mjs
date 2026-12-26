/**
 * Alertas diarias de Business Operations para el cron. La BD recorre las empresas y aísla los fallos:
 * cada fila trae su propio error_code. Aquí nunca se lanza: un fallo de alertas no detiene el resto del cron.
 * @param {()=>PromiseLike<{data:any,error:any}>} scan llamada service_role a business_ops_scan_alerts_system
 */
export async function runBusinessAlerts(scan,{enabled=true,log=console.error}={}){
 if(!enabled)return {status:'disabled',companies:0,items:0,notices:0,failed:0};
 let result;
 try{result=await scan();}catch{result={error:{code:'UNREACHABLE'}};}
 if(result.error||!Array.isArray(result.data)){
  log(JSON.stringify({type:'business_ops_alerts_failed',code:String(result.error?.code??'NO_DATA')}));
  return {status:'failed',companies:0,items:0,notices:0,failed:0};
 }
 const rows=result.data,failed=rows.filter(r=>r.error_code);
 // Sólo identificador de empresa y código SQL: sin títulos, personas ni mensajes de error.
 for(const r of failed)log(JSON.stringify({type:'business_ops_alerts_company_failed',organization_id:r.organization_id,code:String(r.error_code)}));
 const sum=k=>rows.reduce((n,r)=>n+(Number(r[k])||0),0);
 return {status:failed.length?'partial':'ok',companies:rows.length,items:sum('items'),notices:sum('notices'),failed:failed.length};
}
