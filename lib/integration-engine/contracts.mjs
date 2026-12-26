import { IntegrationError } from "./core.mjs";

const fail=(code,message)=>{throw new IntegrationError(code,message)};
const EVENT=/^[a-z][a-z0-9_.-]{0,127}$/;
const FIELD=/^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/;
const TYPES=new Set(["string","number","boolean","object","array","null"]);
const keyOf=(type,version)=>type+"@"+version;
const checkVersion=version=>{
  if(!Number.isSafeInteger(version)||version<1||version>1000)fail("INVALID_CONTRACT","invalid event version");
};
const inspect=(value,def,path,depth)=>{
  if(depth>8)fail("INVALID_EVENT_SCHEMA","schema depth exceeded");
  const type=Array.isArray(value)?"array":value===null?"null":typeof value;
  if(type!==def.type)fail("INVALID_EVENT_SCHEMA","invalid field: "+path);
  if(def.enum && !def.enum.some(v=>v===value))fail("INVALID_EVENT_SCHEMA","field outside enum: "+path);
  if(def.type==="string" && value.length>(def.maxLength ?? 10000))fail("INVALID_EVENT_SCHEMA","field too long: "+path);
  if(def.type==="array" && value.length>(def.maxItems ?? 100))fail("INVALID_EVENT_SCHEMA","array too large: "+path);
  if(def.type==="number" && !Number.isFinite(value))fail("INVALID_EVENT_SCHEMA","nonfinite field: "+path);
};
export function createEventContractRegistry(definitions=[]) {
  if(!Array.isArray(definitions)||definitions.length>200)fail("INVALID_CONTRACT","invalid event definitions");
  const contracts=new Map();
  for(const d of definitions){
    if(!d||typeof d!=="object"||!EVENT.test(d.type)||!Number.isSafeInteger(d.version))fail("INVALID_CONTRACT","invalid descriptor");
    checkVersion(d.version);
    const key=keyOf(d.type,d.version);
    if(contracts.has(key))fail("DUPLICATE_CONTRACT","duplicate contract");
    if(!d.fields||typeof d.fields!=="object"||Array.isArray(d.fields)||
       Object.keys(d.fields).length>40)fail("INVALID_CONTRACT","invalid fields");
    const fields={};
    for(const [name,field] of Object.entries(d.fields)){
      if(!FIELD.test(name)||["__proto__","constructor","prototype"].includes(name)||
         !field||typeof field!=="object"||!TYPES.has(field.type)||
         (field.maxLength!==undefined && (!Number.isInteger(field.maxLength)||field.maxLength<1||field.maxLength>10000))||
         (field.maxItems!==undefined && (!Number.isInteger(field.maxItems)||field.maxItems<1||field.maxItems>100))||
         (field.enum!==undefined && (!Array.isArray(field.enum)||field.enum.length>30||
           field.enum.some(e=>!["string","boolean","number"].includes(typeof e))))) {
        fail("INVALID_CONTRACT","invalid field definition");
      }
      fields[name]={type:field.type,required:field.required===true,
        ...(field.maxLength===undefined?{}:{maxLength:field.maxLength}),
        ...(field.maxItems===undefined?{}:{maxItems:field.maxItems}),
        ...(field.enum===undefined?{}:{enum:[...field.enum]})};
    }
    contracts.set(key,Object.freeze({type:d.type,version:d.version,fields}));
  }
  return {
    validateEvent(event){
      if(!event||typeof event!=="object")fail("INVALID_EVENT_SCHEMA","invalid event");
      const contract=contracts.get(keyOf(event.type,event.version));
      if(!contract)fail("UNKNOWN_EVENT_CONTRACT","event type/version not registered");
      const payload=event.payload;
      if(!payload||typeof payload!=="object"||Array.isArray(payload))fail("INVALID_EVENT_SCHEMA","invalid payload");
      const allowed=new Set(Object.keys(contract.fields));
      for(const [name,def] of Object.entries(contract.fields)){
        if(!Object.prototype.hasOwnProperty.call(payload,name)){
          if(def.required)fail("INVALID_EVENT_SCHEMA","missing required field: "+name);
          continue;
        }
        inspect(payload[name],def,name,0);
      }
      for(const name of Object.keys(payload))if(!allowed.has(name))fail("INVALID_EVENT_SCHEMA","unexpected field: "+name);
      return true;
    },
    list(){return [...contracts.values()].map(c=>({
      type:c.type,version:c.version,
      fields:JSON.parse(JSON.stringify(c.fields)),
    }));},
  };
}
