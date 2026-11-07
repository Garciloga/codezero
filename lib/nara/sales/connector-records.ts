/** Candidate validation shared by Nara and Apollo; never authorizes contacting a person. */
export type SalesProvider='nara'|'apollo';
export type SalesCandidate={
 provider:SalesProvider;external_ref:string;company:string;
 contact_name:string|null;email:string|null;phone:string|null
};
const safeString=(v:unknown)=>typeof v==='string'?v.trim():'';
const asObject=(v:unknown):Record<string,unknown> =>
 v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
export const validCandidate=(v:SalesCandidate):boolean=>
 (v.provider==='nara'||v.provider==='apollo') &&
 /^[\w.:-]{1,200}$/.test(v.external_ref)&&
 v.company.length>=2&&v.company.length<=160&&
 (v.contact_name?.length??0)<=120&&
 (v.email?.length??0)<=200&&(v.phone?.length??0)<=16&&
 (!v.email||/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(v.email))&&
 (!v.phone||/^\+?\d{7,15}$/.test(v.phone));

export function candidateFromInput(provider:SalesProvider,raw:Record<string,unknown>):SalesCandidate|null{
 const external_ref=safeString(raw.external_ref);
 const company=safeString(raw.company);
 const contact_name=safeString(raw.contact_name)||null;
 const email=safeString(raw.email).toLowerCase()||null;
 const phoneRaw=safeString(raw.phone);
 const phone=phoneRaw?(phoneRaw.startsWith('+')?'+':'')+phoneRaw.replace(/\D/g,''):null;
 const v={provider,external_ref,company,contact_name,email,phone};
 return validCandidate(v)?v:null;
}
export function candidateFromApolloAccount(raw:unknown):SalesCandidate|null{
 const r=asObject(raw),id=safeString(r.id);
 if(!id)return null;
 return candidateFromInput('apollo',{external_ref:'account:'+id,company:safeString(r.name),
  phone:safeString(r.sanitized_phone)||safeString(r.phone)});
}
export function candidateFromApolloContact(raw:unknown):SalesCandidate|null{
 const r=asObject(raw),id=safeString(r.id),organization=asObject(r.organization);
 if(!id)return null;
 const first=safeString(r.first_name),last=safeString(r.last_name);
 const name=[first,last].filter(Boolean).join(' ')||safeString(r.name);
 const numbers=Array.isArray(r.phone_numbers)?r.phone_numbers:[];
 const p=asObject(numbers[0]);
 const company=safeString(r.organization_name)||safeString(organization.name);
 return candidateFromInput('apollo',{external_ref:'contact:'+id,company,
  contact_name:name,email:r.email,phone:safeString(p.sanitized_number)});
}
