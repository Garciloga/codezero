/** Harkat email rendering: plain, human-looking messages with optional inline CID images.
 * No tracking pixels, promotional wrappers or remote image URLs.
 * All authored content is escaped; only a tiny, controlled formatting syntax is supported.
 */
export const HARKAT_FROM='Isaac García <isaac.garciloga@garciloga.com>';
export const HARKAT_REPLY_TO='isaac.garciloga@garciloga.com';
export const HARKAT_ATTACHMENT_BUCKET='harkat-communication-attachments';
export const HARKAT_FILE_MAX_BYTES=3*1024*1024;
export const HARKAT_FILES_MAX_COUNT=10;
export const HARKAT_FILES_MAX_TOTAL=18*1024*1024;
export const HARKAT_FILE_TYPES=Object.freeze({
 'application/pdf':['pdf'],
 'image/png':['png'],
 'image/jpeg':['jpg','jpeg'],
 'image/gif':['gif'],
 'image/webp':['webp'],
 'text/plain':['txt'],
 'text/csv':['csv'],
 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':['docx'],
 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':['xlsx'],
 'application/vnd.openxmlformats-officedocument.presentationml.presentation':['pptx']
});
const esc=(s)=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function validHarkatFileMetadata(file,placement='attachment'){
 if(!file||typeof file.name!=='string'||typeof file.type!=='string'||!Number.isSafeInteger(file.size))return false;
 const name=file.name.split(/[\\/]/).pop()||'';
 const ext=name.split('.').pop()?.toLowerCase();
 if(!name||name.length>160||file.size<1||file.size>HARKAT_FILE_MAX_BYTES)return false;
 if(!Object.hasOwn(HARKAT_FILE_TYPES,file.type)||!HARKAT_FILE_TYPES[file.type].includes(ext))return false;
 return placement==='attachment'||(placement==='inline'&&file.type.startsWith('image/'));
}
/** Reject disguised files by checking the actual first bytes, not just client MIME and extension.
 * DOCX/XLSX/PPTX are ZIP containers (no macro-enabled formats accepted).
 */
export function matchingFileSignature(type,bytes){
 if(!(bytes instanceof Uint8Array)||!bytes.length)return false;
 const is=(...n)=>n.every((b,i)=>bytes[i]===b);
 switch(type){
  case 'application/pdf':return is(0x25,0x50,0x44,0x46,0x2d);
  case 'image/png':return is(0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a);
  case 'image/jpeg':return is(0xff,0xd8,0xff);
  case 'image/gif':return new TextDecoder().decode(bytes.subarray(0,6)).match(/^GIF8[79]a$/)!==null;
  case 'image/webp':return is(0x52,0x49,0x46,0x46)&&bytes[8]===0x57&&bytes[9]===0x45&&bytes[10]===0x42&&bytes[11]===0x50;
  case 'text/plain':case 'text/csv':return !bytes.subarray(0,Math.min(1000,bytes.length)).includes(0);
  default:return type.startsWith('application/vnd.openxmlformats-officedocument.')&&(
   is(0x50,0x4b,0x03,0x04)||is(0x50,0x4b,0x05,0x06));
 }
}
const link=(title,url)=>{
 try{const parsed=new URL(url);if(parsed.protocol!=='https:')return esc(title);
  return '<a href="'+esc(parsed.toString())+'" rel="noopener noreferrer">'+esc(title)+'</a>';
 }catch{return esc(title);}
};
function inlineFormatting(line){
 const regex=/\*\*([^*\n]+)\*\*|_([^_\n]+)_|\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/g;
 let output='',last=0,match;
 while((match=regex.exec(line))!==null){
  output+=esc(line.slice(last,match.index));
  output+=match[1]?'<strong>'+esc(match[1])+'</strong>':match[2]?'<em>'+esc(match[2])+'</em>':link(match[3],match[4]);
  last=regex.lastIndex;
 }
 return output+esc(line.slice(last));
}
const marker=/^\[\[imagen:([a-z0-9-]{1,64})\]\]$/;
export function renderHarkatEmail({body,category,attachments=[],unsubscribeUrl=null}){
 if(typeof body!=='string'||!body.trim()||body.length>12000)throw Error('INVALID_EMAIL_BODY');
 const sales=category==='marketing'||category==='product_update';
 if(sales&&(!unsubscribeUrl||!/^https:\/\//i.test(unsubscribeUrl)))throw Error('UNSUBSCRIBE_REQUIRED');
 const images=new Map(attachments.filter(a=>a.is_inline&&/^[a-z0-9-]{1,64}$/.test(a.content_id??'')).map(a=>[a.content_id,a]));
 const parts=body.replace(/\r\n/g,'\n').split('\n');
 const html=parts.map(line=>{
  const m=line.trim().match(marker);
  if(m){
   const item=images.get(m[1]);
   if(!item)throw Error('INLINE_IMAGE_NOT_ATTACHED');
   return '<p><img src="cid:'+esc(m[1])+'" alt="'+esc(item.filename)+'" style="max-width:100%;height:auto"></p>';
  }
  if(!line.trim())return '<p style="margin:0 0 1em"></p>';
  if(line.startsWith('- '))return '<p>• '+inlineFormatting(line.slice(2))+'</p>';
  return '<p>'+inlineFormatting(line)+'</p>';
 }).join('\n');
 const footer=sales?'<p style="font-size:12px;color:#555">Puedes dejar de recibir novedades: <a href="'+esc(unsubscribeUrl)+'">Cancelar suscripción</a>.</p>':'';
 const textBody=parts.map(line=>{
  const m=line.trim().match(marker);
  if(m){
   const image=images.get(m[1]);
   return image?'[Imagen adjunta: '+image.filename+']':'';
  }
  // Plain-text clients should read natural prose rather than the internal
  // editor syntax. The HTML part still preserves the actual formatting.
  return line.replace(/\\*\\*([^*\\n]+)\\*\\*/g,'$1')
   .replace(/_([^_\\n]+)_/g,'$1')
   .replace(/\\[([^\\]\\n]+)\\]\\((https:\\/\\/[^\\s)]+)\\)/g,'$1: $2');
 }).join('\\n');
 return {html:'<!doctype html><html><body>'+html+footer+'</body></html>',
  text:textBody+(sales?'\\n\\nCancelar suscripción: '+unsubscribeUrl:'')};
}
/** One-click HTTPS endpoint is a sibling of the confirmed opt-out page.
 * Mail clients can safely POST without rendering the page or submitting a form.
 */
function oneClickUnsubscribeUrl(confirmationUrl){
 const u=new URL(confirmationUrl);
 if(u.protocol!=='https:'||u.pathname!=='/comunicaciones/baja'
  ||!/^[a-f0-9-]{36}$/i.test(u.searchParams.get('rid')??'')
  ||!/^[a-f0-9]{64}$/.test(u.searchParams.get('token')??''))
  throw Error('INVALID_UNSUBSCRIBE_URL');
 u.pathname='/api/comunicaciones/baja/one-click';
 return u.toString();
}
/** Defines the verified-domain envelope for a future authorized sender.
 * The provider is not invoked in this phase.
 */
export function createHarkatResendPayload({to,subject,body,category,attachments=[],unsubscribeUrl,jobId=null,testId=null}){
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to||''))throw Error('INVALID_EMAIL_RECIPIENT');
 if(typeof subject!=='string'||!subject.trim()||subject.length>180||/[\r\n]/.test(subject))throw Error('INVALID_EMAIL_SUBJECT');
 const rendered=renderHarkatEmail({body,category,attachments,unsubscribeUrl});
 const marketing=category==='marketing'||category==='product_update';
 const oneClick=marketing?oneClickUnsubscribeUrl(unsubscribeUrl):null;
 if(jobId!==null&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(jobId))
  throw Error('INVALID_DELIVERY_JOB');
 if(testId!==null&&(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(testId)||testId.toLowerCase()!==jobId?.toLowerCase()))
  throw Error('INVALID_SELF_TEST_ID');
 return {from:HARKAT_FROM,reply_to:[HARKAT_REPLY_TO],to:[to],subject,html:rendered.html,text:rendered.text,
  ...(oneClick?{headers:{
   'List-Unsubscribe':'<'+oneClick+'>',
   'List-Unsubscribe-Post':'List-Unsubscribe=One-Click'
  }}:{}),
  ...(testId?{tags:[{name:'harkat_test',value:testId.toLowerCase()}]}:
      jobId?{tags:[{name:'harkat_job',value:jobId.toLowerCase()}]}:{}),
  attachments:attachments.map(a=>{
   if(typeof a.base64!=='string'||a.base64.length>HARKAT_FILE_MAX_BYTES*4/3+100)throw Error('ATTACHMENT_CONTENT_REQUIRED');
   return {filename:a.filename,content:a.base64,...(a.mime_type?{content_type:a.mime_type}:{}),...(a.is_inline?{content_id:a.content_id}:{})};
  })};
}
