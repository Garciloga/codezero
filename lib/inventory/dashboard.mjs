// Framework-independent dashboard view model. No credentials, fetching, or sample data.
// product_count is SKU-location count, not distinct SKUs across locations.
function buildDashboard(scope,rows){
 if(!["assets","operations"].includes(scope)||!Array.isArray(rows))throw new Error("invalid dashboard");
 const fields=["asset_count","assigned_count","stored_count","attention_count","product_count","low_stock_count","out_of_stock_count","open_purchase_count"];
 const seen=new Set();
 const locations=rows.map(r=>{
  if(typeof r.location_id!=="string"||!r.location_id||seen.has(r.location_id)||typeof r.location_name!=="string"||!r.location_name.trim()||typeof r.branch_id!=="string"||!r.branch_id)throw new Error("invalid location");
  seen.add(r.location_id);
  const values=Object.fromEntries(fields.map(k=>{const raw=r[k];if(typeof raw!=="number"&&!(typeof raw==="string"&&/^[0-9]+$/.test(raw)))throw new Error("invalid count "+k);const n=Number(raw);if(!Number.isSafeInteger(n)||n<0)throw new Error("invalid count "+k);return [k,n]}));
  if(values.assigned_count+values.stored_count!==values.asset_count||values.attention_count>values.asset_count||values.low_stock_count+values.out_of_stock_count>values.product_count)throw new Error("inconsistent counts");
  if(scope==="operations"&&fields.slice(0,4).some(k=>values[k]!==0))throw new Error("asset data in operations scope");
  return {id:r.location_id,name:r.location_name,branchId:r.branch_id,...values};
 });
 const totals=Object.fromEntries(fields.map(k=>{const value=locations.reduce((sum,r)=>sum+r[k],0);if(!Number.isSafeInteger(value))throw new Error("count overflow");return [k,value]}));
 return {scope,locations,totals,empty:locations.length===0};
}
export { buildDashboard };
