// Historical artifacts retained for traceability; both are debug builds in quarantine.
// Changing the distribution channel does not change the signing certificate or certify physical QA.
export const PREVIOUS_APPROVED_ANDROID_RELEASE = Object.freeze({
  url: 'https://codezero-nine.vercel.app/downloads/garciloga-1.2.0.apk',
  version: '1.2.0',
  distributable: false,
  sha256: '04a93ff636f8d2baed2d36214f1fe6a27fcc151f217734541676c652ac812d22',
});
export const APPROVED_ANDROID_RELEASE = Object.freeze({
  url: 'https://codezero-nine.vercel.app/downloads/garciloga-1.3.0.apk',
  version: '1.3.0',
  distributable: false,
  sha256: '3fc957790860248dbdd5579ee6436c142bd7fdfadef4945505c27c35dd86b2cd',
});
export const APPROVED_ANDROID_ARTIFACTS = Object.freeze([
  Object.freeze({...PREVIOUS_APPROVED_ANDROID_RELEASE,versionCode:9,bytes:2569108,buildType:'debug',certificateSha256:'fbac983629cc2e5e5307efd7374716251a2d2a07f9e88f4169088eae7321b340'}),
  Object.freeze({...APPROVED_ANDROID_RELEASE,versionCode:11,bytes:2707837,buildType:'debug',certificateSha256:'6d8af3aa4fd02fdbff3e9810921ecb35312962cada4b3bb8b595394d1042749e'}),
]);
