// Framework-independent form commands; server must revalidate and authorize every action.
const specs={
 "attach":{"label":"Vincular accesorio","fields":[["parent_id","Equipo principal","asset",true],["child_id","Accesorio","asset",true],["reason","Motivo","text",true]]},
 "detach":{"label":"Desvincular accesorio","fields":[["parent_id","Equipo principal","asset",true],["child_id","Accesorio","asset",true],["reason","Motivo","text",true]]},
 "asset": {
  "label": "Registrar activo",
  "fields": [
   [
    "tag",
    "Código de activo",
    "text",
    true
   ],
   [
    "name",
    "Nombre",
    "text",
    true
   ],
   [
    "category_id",
    "Categoría",
    "category",
    true
   ],
   [
    "manufacturer",
    "Fabricante",
    "text",
    false
   ],
   [
    "model",
    "Modelo",
    "text",
    false
   ],
   [
    "serial",
    "Número de serie",
    "text",
    false
   ],
   [
    "location_id",
    "Ubicación inicial",
    "location",
    true
   ]
  ]
 },
 "product": {
  "label": "Registrar producto",
  "fields": [
   [
    "sku",
    "SKU",
    "text",
    true
   ],
   [
    "name",
    "Nombre",
    "text",
    true
   ],
   [
    "category_id",
    "Categoría",
    "category",
    true
   ],
   [
    "barcode",
    "Código de barras",
    "text",
    false
   ],
   [
    "unit",
    "Unidad de medida",
    "text",
    true
   ],
   [
    "unit_scale",
    "Decimales de unidad",
    "scale",
    true
   ],
   [
    "tracks_lots",
    "Control por lotes",
    "boolean",
    true
   ]
  ]
 },
 "supplier": {
  "label": "Registrar proveedor",
  "fields": [
   [
    "name",
    "Nombre del proveedor",
    "text",
    true
   ],
   [
    "tax_reference",
    "Referencia fiscal",
    "text",
    false
   ],
   [
    "payment_terms",
    "Condiciones de pago",
    "text",
    false
   ],
   [
    "lead_days",
    "Días de entrega",
    "integer",
    false
   ]
  ]
 },
 "contact": {
  "label": "Registrar contacto",
  "fields": [
   [
    "supplier_id",
    "Proveedor",
    "supplier",
    true
   ],
   [
    "name",
    "Nombre",
    "text",
    true
   ],
   [
    "email",
    "Correo",
    "email",
    false
   ],
   [
    "phone",
    "Teléfono",
    "text",
    false
   ],
   [
    "position",
    "Cargo",
    "text",
    false
   ],
   [
    "is_primary",
    "Contacto principal",
    "boolean",
    true
   ]
  ]
 },
 "assign": {
  "label": "Asignar activo",
  "fields": [
   [
    "asset_id",
    "Activo",
    "asset",
    true
   ],
   [
    "location_id",
    "Ubicación de entrega",
    "location",
    true
   ],
   [
    "custodian_id",
    "Colaborador",
    "member",
    true
   ],
   [
    "expected_version",
    "Versión del activo",
    "version",
    true
   ],
   [
    "reason",
    "Motivo",
    "text",
    true
   ]
  ]
 },
 "return": {
  "label": "Devolver activo",
  "fields": [
   [
    "asset_id",
    "Activo",
    "asset",
    true
   ],
   [
    "location_id",
    "Ubicación de resguardo",
    "location",
    true
   ],
   [
    "custodian_id",
    "Colaborador que devuelve",
    "member",
    true
   ],
   [
    "expected_version",
    "Versión del activo",
    "version",
    true
   ],
   [
    "condition",
    "Condición",
    "condition",
    true
   ],
   [
    "reason",
    "Motivo",
    "text",
    true
   ]
  ]
 },
 "stock": {
  "label": "Registrar movimiento",
  "fields": [
   [
    "product_id",
    "Producto",
    "product",
    true
   ],
   [
    "location_id",
    "Ubicación",
    "location",
    true
   ],
   [
    "lot_id",
    "Lote",
    "lot",
    false
   ],
   [
    "kind",
    "Tipo de movimiento",
    "movement",
    true
   ],
   [
    "quantity",
    "Cantidad en unidad base",
    "quantity",
    true
   ],
   [
    "reason",
    "Motivo",
    "text",
    true
   ]
  ]
 },
 "purchase": {
  "label": "Preparar orden de compra",
  "fields": [
   [
    "supplier_id",
    "Proveedor",
    "supplier",
    true
   ],
   [
    "location_id",
    "Destino",
    "location",
    true
   ],
   [
    "currency",
    "Moneda",
    "currency",
    true
   ],
   [
    "product_id",
    "Producto",
    "product",
    true
   ],
   [
    "quantity",
    "Cantidad en unidad base",
    "quantity",
    true
   ],
   [
    "unit_cost_minor",
    "Costo unitario en unidad monetaria menor",
    "integer",
    false
   ]
  ]
 }
};
function validateCommand(kind,input){
 if(!Object.prototype.hasOwnProperty.call(specs,kind)||!input||typeof input!=="object"||Array.isArray(input))throw new Error("Formulario inválido");
 const fields=specs[kind].fields,allowed=new Set(fields.map(f=>f[0]));
 if(Object.keys(input).some(k=>!allowed.has(k)))throw new Error("Campo no permitido");
 const out={};
 for(const [key,label,type,required] of fields){
  const raw=input[key];if(raw==null||raw===""){if(required)throw new Error(label+": requerido");out[key]=null;continue}
  if(typeof raw!=="string")throw new Error(label+": formato inválido");
  const v=raw.trim();if(!v){if(required)throw new Error(label+": requerido");out[key]=null;continue}
  if(type==="boolean"){if(!["true","false"].includes(v))throw new Error(label+": opción inválida");out[key]=v==="true";continue}
  if(["quantity","integer","version","scale"].includes(type)){
   if(!/^[0-9]+$/.test(v)||!Number.isSafeInteger(Number(v)))throw new Error(label+": entero inválido");
   const n=Number(v);if((type==="quantity"||type==="version")&&n<1||type==="scale"&&n>6)throw new Error(label+": fuera de rango");out[key]=n;continue
  }
  if(["category","location","supplier","asset","member","product","lot"].includes(type)&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v))throw new Error(label+": identificador inválido");
  if(type==="condition"&&!["new","good","fair","damaged","lost","maintenance"].includes(v))throw new Error(label+": opción inválida");
  if(type==="movement"&&!["receive","sale","consume","waste","customer_return","supplier_return"].includes(v))throw new Error(label+": movimiento no permitido");
  if(type==="currency"&&!/^[A-Z]{3}$/.test(v))throw new Error(label+": moneda inválida");
  if(type==="email"&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))throw new Error(label+": correo inválido");
  const limits={tag:100,sku:100,name:160,unit:32,reason:500};
  if(v.length>(limits[key]??300))throw new Error(label+": demasiado largo");
  out[key]=v;
 }
 if(kind==="asset"&&out.serial&&!out.manufacturer)throw new Error("Fabricante requerido para número de serie");
 if((kind==='attach'||kind==='detach')&&out.parent_id===out.child_id)throw new Error('El accesorio debe ser distinto del equipo principal');
 return {kind,fields:out};
}
export {specs,validateCommand};
