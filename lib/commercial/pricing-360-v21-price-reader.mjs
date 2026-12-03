/** Read-only QA catalog adapter. Never provisions products or creates a checkout. */
export async function collectTestPriceReadback(manifest,reader){
 if(!Array.isArray(manifest)||manifest.length!==6||new Set(manifest.map(x=>x.lookupKey)).size!==6||manifest.some(x=>x.livemode!==false||x.canPurchase!==false||x.catalogVersion!=="2026-11-26-v2.1"||!/^gc_360_v2_1_(essential|professional|360)_mxn_(month|year)$/.test(x.lookupKey)))throw Error("QA_MANIFEST_INVALID");
 if(!reader||typeof reader.listPrices!=="function"||typeof reader.retrieveProduct!=="function")throw Error("QA_READER_INVALID");
 const bindings=[],errors=[];
 for(const sku of manifest){
  const page=await reader.listPrices({lookup_keys:[sku.lookupKey],active:true,limit:2});
  if(!page||!Array.isArray(page.data)||page.has_more!==false||page.data.length!==1){errors.push(sku.lookupKey+":MISSING_OR_DUPLICATE");continue;}
  const price=page.data[0];
  if(price?.livemode!==false||price.lookup_key!==sku.lookupKey||typeof price.product!=="string"||!/^prod_[A-Za-z0-9]+$/.test(price.product)){errors.push(sku.lookupKey+":MODE_OR_PRODUCT_INVALID");continue;}
  const product=await reader.retrieveProduct(price.product);
  if(product?.livemode!==false||product.deleted===true||product.id!==price.product){errors.push(sku.lookupKey+":PRODUCT_INVALID");continue;}
  bindings.push({price,product});
 }
 return {bindings,errors,canPurchase:false};
}
