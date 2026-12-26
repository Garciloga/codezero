// Versioned label payload, not an authorization token. Resolve with authenticated asset detail RPC.
function createAssetLabel(org,asset){
 const valid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 if(!valid(org)||!valid(asset))throw Error("Identificador de etiqueta inválido");
 return `GRC-INV:1:${org.toLowerCase()}:${asset.toLowerCase()}`;
}
function parseAssetLabel(raw,organizationId){
 if(typeof raw!=="string"||raw.length!==83||typeof organizationId!=="string")throw Error("Etiqueta inválida");
 const match=/^GRC-INV:1:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(raw);
 if(!match||match[1].toLowerCase()!==organizationId.toLowerCase())throw Error("Etiqueta inválida para esta organización");
 return {organizationId:match[1].toLowerCase(),assetId:match[2].toLowerCase()};
}
export {createAssetLabel,parseAssetLabel};
