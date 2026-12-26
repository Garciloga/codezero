/** Pure guards for user-owned, same-origin mobile notification navigation. */
export type MobileNotice = {id:string;title:string;href:string;at:string;read:boolean};

export function internalNoticeHref(value: unknown): string | null {
  if(typeof value!=="string" || value.length>512 || !value.startsWith("/") ||
    value.startsWith("//") || /[\u0000-\u001f\\]/.test(value) || /%(?:2f|5c|00)/i.test(value)) return null;
  try {
    const url=new URL(value,"https://garciloga.invalid");
    if(url.origin!=="https://garciloga.invalid") return null;
    return url.pathname+url.search;
  } catch {return null;}
}
export function safeMobileNotice(value: unknown): MobileNotice | null {
  if(!value || typeof value!=="object") return null;
  const item=value as Record<string,unknown>;
  const href=internalNoticeHref(item.href);
  if(!href || typeof item.id!=="string" || item.id.length<1 || item.id.length>160 ||
    typeof item.title!=="string" || item.title.length<1 || item.title.length>200 ||
    typeof item.at!=="string" || item.at.length>80 ||
    typeof item.read!=="boolean") return null;
  return {id:item.id,title:item.title,href,at:item.at,read:item.read};
}
