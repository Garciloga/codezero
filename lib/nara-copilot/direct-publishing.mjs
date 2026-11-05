/**
 * Nara Copilot — strict, side-effect-free preflight for direct social publishing.
 * No OAuth, writes, external requests, secrets or deployment toggles here.
 * A valid draft is NEVER an authorization or proof of publication.
 */
export const DIRECT_NETWORKS = Object.freeze({
  facebook: Object.freeze({label:'Facebook · Página',mediaRequired:false,permission:'pages_manage_posts y Page access token',provider:'Meta Graph API'}),
  instagram: Object.freeze({label:'Instagram · Profesional',mediaRequired:true,permission:'instagram_content_publish, cuenta profesional y autorización Meta',provider:'Instagram Graph API'}),
  linkedin: Object.freeze({label:'LinkedIn · Página empresarial',mediaRequired:false,permission:'w_organization_social y rol administrador de la página',provider:'LinkedIn Posts API'}),
  tiktok: Object.freeze({label:'TikTok',mediaRequired:true,permission:'video.publish, autorización del creador y auditoría para publicación pública',provider:'TikTok Content Posting API'}),
});
const MAX_COPY_LENGTH=2200;
const PUBLIC_MEDIA_EXT=/\.(?:png|jpe?g|webp|mp4|mov)$/i;
const TOKEN_PATTERN=/\b(?:sk-[a-z0-9_-]{12,}|(?:access[_ -]?token|api[_ -]?key|client[_ -]?secret|password|contrase(?:n|ñ)a|bearer)\s*[:=]\s*\S{5,})/i;

export function assessDirectDraft(value, now=Date.now()){
  const issues=[];
  const input=value && typeof value==='object' && !Array.isArray(value)?value:{};
  const network=typeof input.network==='string'?input.network:'';
  const config=Object.hasOwn(DIRECT_NETWORKS,network)?DIRECT_NETWORKS[network]:null;
  if(!config)issues.push('INVALID_NETWORK');
  const caption=typeof input.caption==='string'?input.caption.trim():'';
  if(!caption||caption.length>MAX_COPY_LENGTH)issues.push('INVALID_CAPTION');
  if(TOKEN_PATTERN.test(caption))issues.push('SENSITIVE_CONTENT');
  const media=typeof input.mediaUrl==='string'?input.mediaUrl.trim():'';
  if(media){
    try {
      const url=new URL(media);
      if(url.protocol!=='https:' || !['garciloga.com','www.garciloga.com'].includes(url.hostname.toLowerCase()) ||
         url.username || url.password || url.hash || !PUBLIC_MEDIA_EXT.test(url.pathname) ||
         [...url.searchParams.keys()].some(key=>/token|secret|key|auth|signature|session/i.test(key)))issues.push('INVALID_MEDIA_URL');
    }catch{issues.push('INVALID_MEDIA_URL');}
  }else if(config?.mediaRequired){issues.push('MEDIA_REQUIRED');}
  const scheduledAt=typeof input.scheduledAt==='string'?input.scheduledAt.trim():'';
  const iso=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;
  const when=Date.parse(scheduledAt);
  if(!iso.test(scheduledAt)||!Number.isFinite(when)||when<now+15*60000||when>now+90*86400000)issues.push('INVALID_SCHEDULE');
  const isValid=issues.length===0;
  return Object.freeze({
    validDraft:isValid,
    canPublish:false,
    status:isValid?'PENDING_OFFICIAL_OAUTH':'DRAFT_NEEDS_CORRECTION',
    network:config?network:null,
    provider:config?.provider??null,
    permission:config?.permission??null,
    requiresMedia:config?.mediaRequired??null,
    issues,
    nextStep:isValid?'REGISTER_OFFICIAL_APP_AND_AUTHORIZE':'CORRECT_DRAFT',
    persisted:false,
    published:false,
  });
}
