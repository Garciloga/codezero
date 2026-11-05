/** Pure, fail-closed transformation of Meta /me/permissions and /me/accounts. */
const ID=/^[1-9][0-9]{3,29}$/;
const REQUIRED_FACEBOOK=['pages_show_list','pages_read_engagement','pages_manage_posts'];
const REQUIRED_INSTAGRAM=['pages_show_list','pages_read_engagement','instagram_basic','instagram_content_publish'];
export const META_REQUIRED_SCOPES=Object.freeze({facebook:Object.freeze(REQUIRED_FACEBOOK),instagram:Object.freeze(REQUIRED_INSTAGRAM)});
export function inspectMetaPages(accounts,permissions){
  const granted=new Set();
  if(Array.isArray(permissions?.data)){
    for(const item of permissions.data){
      if(item&&typeof item.permission==='string'&&item.status==='granted')granted.add(item.permission);
    }
  }
  const pages=[];
  const secretTokens=new Map();
  if(!Array.isArray(accounts?.data))return {pages,secretTokens,truncated:false};
  for(const entry of accounts.data.slice(0,50)){
    if(!entry||typeof entry.id!=='string'||!ID.test(entry.id)||
      typeof entry.name!=='string'||entry.name.trim().length<1||entry.name.length>160)continue;
    const tasks=Array.isArray(entry.tasks)?entry.tasks.filter(v=>typeof v==='string'):[];
    const canManage=tasks.includes('CREATE_CONTENT')||tasks.includes('MANAGE');
    const instagramId=typeof entry.instagram_business_account?.id==='string'&&
      ID.test(entry.instagram_business_account.id)?entry.instagram_business_account.id:null;
    const hasToken=typeof entry.access_token==='string'&&entry.access_token.length>=12&&entry.access_token.length<=8192;
    const facebook=hasToken&&canManage&&REQUIRED_FACEBOOK.every(scope=>granted.has(scope));
    const instagram=hasToken&&canManage&&instagramId!==null&&REQUIRED_INSTAGRAM.every(scope=>granted.has(scope));
    pages.push({id:entry.id,name:entry.name.trim(),instagramId,
      facebookReady:facebook,instagramReady:instagram,
      needsFacebookScopes:REQUIRED_FACEBOOK.filter(scope=>!granted.has(scope)),
      needsInstagramScopes:REQUIRED_INSTAGRAM.filter(scope=>!granted.has(scope)),
      hasPublishingTask:canManage});
    if(hasToken)secretTokens.set(entry.id,entry.access_token);
  }
  return {pages,secretTokens,truncated:!!accounts.paging?.next||accounts.data.length>50};
}
export function validateSelectedAssets(catalog,pageId,networks){
  if(typeof pageId!=='string'||!ID.test(pageId)||!Array.isArray(networks)||
     networks.length<1||networks.length>2||new Set(networks).size!==networks.length||
     networks.some(n=>n!=='facebook'&&n!=='instagram'))return {ok:false,reason:'INVALID_SELECTION'};
  const page=catalog.pages.find(p=>p.id===pageId);
  if(!page)return {ok:false,reason:'PAGE_NOT_AUTHORIZED'};
  if(networks.includes('facebook')&&!page.facebookReady)return {ok:false,reason:'FACEBOOK_NOT_AUTHORIZED'};
  if(networks.includes('instagram')&&!page.instagramReady)return {ok:false,reason:'INSTAGRAM_NOT_AUTHORIZED'};
  const token=catalog.secretTokens.get(pageId);
  if(typeof token!=='string'||!token)return {ok:false,reason:'PAGE_TOKEN_MISSING'};
  return {ok:true,page,token,networks:[...networks]};
}
