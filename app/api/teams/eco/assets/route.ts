import {createHash,randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {ecoContext,ecoItem} from '../../../../../lib/eco/server';
import {ASSET_MAX_BYTES,assetName,pdfIsSafe,sniffAsset} from '../../../../../lib/eco/assets';
import {errorCode} from '../../../../../lib/eco/ecosystem';
import {isUuid,trustedWorkspaceMutation} from '../../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {boundedForm} from '../../../../../lib/bounded-form';
export const runtime='nodejs';
const BUCKET='eco-assets';
const noStore={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};

/** Entrega un archivo solo si la persona puede ver el elemento al que pertenece. */
export async function GET(req:Request){
 const u=new URL(req.url),org=u.searchParams.get('organization_id')??'',id=u.searchParams.get('asset_id')??'';
 if(!isUuid(org)||!isUuid(id))return new Response(null,{status:400,headers:noStore});
 const c=await ecoContext(org);if(!c)return new Response(null,{status:404,headers:noStore});
 const a=await c.admin.from('eco_assets').select('item_id,name,mime,storage_path').eq('id',id).eq('organization_id',org).maybeSingle();
 if(a.error||!a.data)return new Response(null,{status:404,headers:noStore});
 const item=await ecoItem(c,a.data.item_id);if(!item)return new Response(null,{status:404,headers:noStore});
 const f=await c.admin.storage.from(BUCKET).download(a.data.storage_path);if(f.error||!f.data)return new Response(null,{status:404,headers:noStore});
 const pdf=a.data.mime==='application/pdf';
 return new Response(await f.data.arrayBuffer(),{headers:{...noStore,'Content-Type':a.data.mime,'Content-Security-Policy':"default-src 'none'; sandbox",
  'Content-Disposition':`${pdf?'attachment':'inline'}; filename*=UTF-8''${encodeURIComponent(a.data.name)}`}});
}

/** Subir (editoras) o quitar un archivo. Imágenes se re-codifican a WebP sin metadatos; PDF activos se rechazan. */
export async function POST(req:Request){
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403,headers:noStore});
 const form=await boundedForm(req,ASSET_MAX_BYTES+65536).catch(()=>null);if(!form)return new Response(null,{status:413,headers:noStore});
 const org=String(form.get('organization_id')??''),item=String(form.get('item_id')??''),module=String(form.get('module')??'');
 if(!isUuid(org)||!isUuid(item)||!/^[a-z_]{3,20}$/.test(module))return new Response(null,{status:400,headers:noStore});
 const back=(p:Record<string,string>)=>{const url=new URL(`/teams/${org}/eco/${module}/${item}`,req.url);for(const [k,v] of Object.entries(p))url.searchParams.set(k,v);return Response.redirect(url,303);};
 const c=await ecoContext(org);if(!c?.editor)return back({error:'FORBIDDEN'});
 const rate=await consumeRateLimit('eco-assets:'+c.user.id,30,600);if(!rate.allowed)return new Response(null,{status:429,headers:noStore});
 if(form.get('action')==='remove'){
  const asset=String(form.get('asset_id')??'');if(!isUuid(asset))return new Response(null,{status:400,headers:noStore});
  const {data,error}=await c.admin.rpc('eco_remove_asset',{p_org:org,p_actor:c.user.id,p_asset:asset});
  if(error)return back({error:errorCode(error.message)});
  await c.admin.storage.from(BUCKET).remove([String(data)]);return back({done:'asset_removed'});
 }
 const file=form.get('file');if(!(file instanceof File)||file.size<1||file.size>ASSET_MAX_BYTES)return back({error:'INVALID_FILE'});
 const raw=new Uint8Array(await file.arrayBuffer()),kind=sniffAsset(raw);
 let body:Buffer,mime:string,ext:string;
 if(kind==='pdf'){if(!pdfIsSafe(raw))return back({error:'INVALID_FILE'});body=Buffer.from(raw);mime='application/pdf';ext='pdf';}
 else if(kind==='image'){try{body=await sharp(raw,{limitInputPixels:40_000_000}).rotate().resize({width:2000,height:2000,fit:'inside',withoutEnlargement:true}).webp({quality:82}).toBuffer();}catch{return back({error:'INVALID_FILE'});}mime='image/webp';ext='webp';}
 else return back({error:'INVALID_FILE'});
 const sha=createHash('sha256').update(body).digest('hex'),path=`${org}/${randomUUID()}.${ext}`;
 const up=await c.admin.storage.from(BUCKET).upload(path,body,{contentType:mime,upsert:false});if(up.error)return back({error:'SAVE_FAILED'});
 const name=assetName(file.name).replace(/\.[A-Za-z0-9]{1,5}$/,'')+'.'+ext;
 const {error}=await c.admin.rpc('eco_add_asset',{p_org:org,p_actor:c.user.id,p_item:item,p_name:name,p_mime:mime,p_bytes:body.length,p_sha:sha,p_path:path});
 if(error){await c.admin.storage.from(BUCKET).remove([path]);return back({error:errorCode(error.message)});}
 return back({done:'asset'});
}
