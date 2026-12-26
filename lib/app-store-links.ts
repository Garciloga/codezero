/** Lote 7.4–7.5 · domain verification files for the store apps. Nothing is published until the
 * fingerprints and team id exist (they come from Google Play Console and Apple Developer after purchase). */
type Env=Record<string,string|undefined>;
const SHA256=/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;
export const ANDROID_PACKAGE_DEFAULT='com.garciloga.app';
export const IOS_BUNDLE_DEFAULT='com.garciloga.app';

/** Digital Asset Links for the Android Trusted Web Activity; null until at least one valid fingerprint is set. */
export function assetLinks(env:Env=process.env){
 const prints=(env.GARCILOGA_ANDROID_SHA256??'').split(',').map(s=>s.trim().toUpperCase()).filter(s=>SHA256.test(s));
 if(!prints.length)return null;
 return [{relation:['delegate_permission/common.handle_all_urls'],target:{namespace:'android_app',package_name:env.GARCILOGA_ANDROID_PACKAGE||ANDROID_PACKAGE_DEFAULT,sha256_cert_fingerprints:prints}}];
}
/** Universal links for the iOS app; only learner paths open in the app, never internal or API routes. */
export function appleAppSiteAssociation(env:Env=process.env){
 const team=(env.GARCILOGA_APPLE_TEAM_ID??'').trim();
 if(!/^[A-Z0-9]{10}$/.test(team))return null;
 const appID=`${team}.${env.GARCILOGA_IOS_BUNDLE_ID||IOS_BUNDLE_DEFAULT}`;
 return {applinks:{details:[{appIDs:[appID],components:[
  {'/':'/internal/*',exclude:true},{'/':'/api/*',exclude:true},{'/':'/admin/*',exclude:true},
  {'/':'/dashboard*'},{'/':'/inicio*'},{'/':'/learn/*'},{'/':'/role-skills*'},{'/':'/tool-labs*'},{'/':'/growth*'},{'/':'/diplomas/*'},{'/':'/teams/*'}]}]},
  webcredentials:{apps:[appID]}};
}
