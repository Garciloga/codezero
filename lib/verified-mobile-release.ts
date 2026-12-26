import 'server-only';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {getAndroidApkRelease} from './mobile-downloads.mjs';
import {APPROVED_ANDROID_RELEASE} from './android-approved-release.mjs';

/** Only the owner's existing approved artifact can be served. Environment
 * metadata alone cannot approve a replacement APK or arbitrary remote URL.
 * The hash pins the approved bytes; it does not certify new builds/signatures.
 */
export async function verifiedAndroidRelease(){
 const release=getAndroidApkRelease();
 if(!release||!APPROVED_ANDROID_RELEASE.distributable||release.url!==APPROVED_ANDROID_RELEASE.url||release.version!==APPROVED_ANDROID_RELEASE.version||release.sha256!==APPROVED_ANDROID_RELEASE.sha256)return null;
 try{
  const bytes=await readFile(join(process.cwd(),'public/downloads/garciloga-1.2.0.apk'));
  if(bytes.length!==2569108||createHash('sha256').update(bytes).digest('hex')!==release.sha256)return null;
  return release;
 }catch{return null;}
}
