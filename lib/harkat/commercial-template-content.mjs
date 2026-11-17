import {createHash} from 'node:crypto';
/** Namespace CID identities without changing the approved visible email. */
export function personalizeCommercialTemplate(template,email){
 const prefix=createHash('sha256').update(template.version+':'+email.trim().toLowerCase()).digest('hex').slice(0,16)+'-';
 let body=template.body;
 const files=template.files.map(file=>{
  if(!file.content_id)return file;
  const cid=prefix+file.content_id;
  body=body.replaceAll('[[imagen:'+file.content_id+']]','[[imagen:'+cid+']]');
  return {...file,content_id:cid};
 });
 return {...template,body,files};
}
