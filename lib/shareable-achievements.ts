/** Private, read-only presentation of already verified achievements. Sharing is always an explicit separate action. */
export type AchievementSkill={key:string;name:string;level:number;count:number};
export type AchievementCertificate={id:string;title:string;issued_at:string};
export type CertificatePublication={certificate_id:string;public_id:string|null;status:string};
export type CertificateAchievement={id:string;title:string;issuedAt:string;publicPath:string|null};
export type AchievementGallery={status:'ready'|'unavailable';skills:AchievementSkill[];certificates:CertificateAchievement[];publicCertificates:number};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function shareableAchievements(
  skills:readonly AchievementSkill[]|null,
  certificates:readonly AchievementCertificate[]|null,
  publications:readonly CertificatePublication[]|null
):AchievementGallery{
 if(skills===null||certificates===null||publications===null)
  return {status:'unavailable',skills:[],certificates:[],publicCertificates:0};
 const eligible=skills.filter(s=>s&&typeof s.key==='string'&&typeof s.name==='string'&&
  Number.isInteger(s.count)&&s.count>=3&&Number.isInteger(s.level)&&s.level>=3&&s.level<=4);
 const published=new Map(publications.filter(p=>p.status==='verified'&&
  typeof p.public_id==='string'&&UUID.test(p.public_id)).map(p=>[p.certificate_id,p.public_id]));
 const cards=certificates.filter(c=>c&&UUID.test(c.id)&&typeof c.title==='string'&&
  Number.isFinite(Date.parse(c.issued_at))).map(c=>({
  id:c.id,title:c.title,issuedAt:c.issued_at,
  publicPath:published.has(c.id)?'/verify/'+published.get(c.id):null
 }));
 return {status:'ready',skills:eligible,certificates:cards,publicCertificates:cards.filter(c=>c.publicPath!==null).length};
}
/** Only a public, already-verified path may be shared off-platform. */
export function publicAchievementUrl(path:string|null):string|null{
 return typeof path==='string'&&/^\/verify\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(path)
  ?'https://garciloga.com'+path:null;
}
export function linkedInAchievementUrl(path:string|null):string|null{
 const url=publicAchievementUrl(path);
 return url?'https://www.linkedin.com/sharing/share-offsite/?url='+encodeURIComponent(url):null;
}
