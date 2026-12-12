function buildCustodyCommand(asset,location,mode,fields){
 const id=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 if(!asset||!id(asset.id)||!id(location)||!Number.isSafeInteger(asset.version)||asset.version<1||!fields||!["assign","loan","return"].includes(mode))throw Error("Activo o acción inválida.");
 const reason=typeof fields.reason==="string"?fields.reason.trim():"";
 if(!reason||reason.length>500)throw Error("Indica un motivo de hasta 500 caracteres.");
 const returning=mode==="return";
 if(returning?(!asset.can_return||!["assigned","loaned"].includes(asset.status)):(!asset.can_assign||asset.status!=="stored"||!["new","good","fair"].includes(asset.condition)))throw Error("La custodia no permite esta acción.");
 const custodian=returning?asset.custodian_id:fields.member;
 if(!id(custodian))throw Error("Selecciona un colaborador.");
 const payload={asset_id:asset.id,location_id:location,custodian_id:custodian,expected_version:asset.version,reason};
 if(returning){
 if(!["new","good","fair","damaged","lost","maintenance"].includes(fields.condition))throw Error("Selecciona la condición de devolución.");
 payload.condition=fields.condition;
 }
 if(mode==="loan"){
 const due=Date.parse(fields.due_at);
 if(!Number.isFinite(due)||due<=Date.now())throw Error("Selecciona una fecha de devolución futura.");
 payload.due_at=new Date(due).toISOString();
 }
 return {kind:mode,fields:payload};
}
export {buildCustodyCommand};
