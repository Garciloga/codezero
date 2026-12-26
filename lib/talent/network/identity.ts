import {createHash} from 'node:crypto';
export function normalizeEmail(raw:string){const v=String(raw??'').trim().toLowerCase();return /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/.test(v)?v:null;}
export function normalizePhone(raw:string){const d=String(raw??'').replace(/[^\d+]/g,'').replace(/(?!^)\+/g,'');const digits=d.replace('+','');return digits.length>=8&&digits.length<=15?digits.slice(-10):null;}
/** Hash con pimienta: el contacto en claro no se usa como llave ni se expone en búsqueda. */
export function contactPepper(env:Record<string,string|undefined>=process.env){
 const v=env.TALENT_CONTACT_PEPPER;
 if(v&&v.length>=32)return v;
 if(env.NODE_ENV==='production')throw Error('TALENT_CONTACT_PEPPER_REQUIRED');
 return 'talent-network-dev';
}
export function contactHash(value:string|null,pepper?:string){if(value&&!pepper)pepper=contactPepper();return value?createHash('sha256').update(pepper+':'+value).digest('hex'):null;}
export function maskEmail(email:string|null){if(!email)return null;const [u,d]=email.split('@');return (u.slice(0,1)||'')+'***@'+d;}
