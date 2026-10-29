import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('notifications reuse the 1.3.1-approved G and add authenticated quick navigation',()=>{
 const root='mobile/android/app/src/main/';
 const receiver=read(root+'java/com/garciloga/android/StudyReminderReceiver.kt');
 const push=read(root+'java/com/garciloga/android/GarcilogaMessagingService.kt');
 const act=read(root+'java/com/garciloga/android/EngagementActivity.kt');
 const manifest=read(root+'AndroidManifest.xml');
 for(const s of [receiver,push]){assert.match(s,/R\.drawable\.ic_stat_garciloga/);assert.doesNotMatch(s,/android\.R\.drawable\.ic_dialog_info/);}
 assert.match(receiver,/eng_open_challenge/);assert.match(receiver,/eng_snooze/);
 assert.match(receiver,/SNOOZE/);assert.match(receiver,/EngagementPreferences\.allowed\(context\)/);
 assert.match(receiver,/accountId\.isBlank\(\)/);
 assert.match(receiver,/setAndAllowWhileIdle/);
 assert.match(receiver,/setAuthenticationRequired\(true\)/);
 assert.match(push,/eng_open_notice/);assert.match(push,/safeHref\(message\.data\["href"\]\)/);
 assert.match(act,/pendingLessonForAccount/);assert.match(act,/onNewIntent/);
 assert.match(manifest,/default_notification_icon.*ic_stat_garciloga/);
 const icon=read(root+'res/drawable/ic_stat_garciloga.xml');
 assert.match(icon,/viewportWidth="24"/);
});
test('new native actions are translated and staged for a NEW 1.3.2 APK',()=>{
 for(const lng of ['', '-en','-fr','-pt']){
  const content=read('mobile/android/app/src/main/res/values'+lng+'/engagement.xml');
  for(const name of ['eng_open_challenge','eng_snooze','eng_open_notice'])assert.ok(content.includes('name="'+name+'"'),lng+':'+name);
 }
 const build=read('mobile/android/app/build.gradle.kts');
 assert.match(build,/versionCode = 13/);assert.match(build,/versionName = "1\.3\.2"/);
});

test('Windows local build uses selected JAVA_HOME without fragile Gradle -D quoting',()=>{
 const ps=read('scripts/build-garciloga-android-1.3.2.ps1');
 assert.match(ps,/\$env:JAVA_HOME = \$selectedJava/);
 assert.match(ps,/\$env:PATH = \(Join-Path \$selectedJava 'bin'\)/);
 assert.match(ps,/& \(Join-Path \$android 'gradlew\.bat'\) '--no-daemon' ':app:assembleDebug' ':app:lintDebug'/);
 assert.doesNotMatch(ps,/"-Dorg\.gradle\.java\.home=\$selectedJava"/);
});

test('Android AAPT2 resource strings escape ASCII apostrophes in all new localized actions',()=>{
 for(const locale of ['', '-en', '-fr', '-pt']){
  const xml=read('mobile/android/app/src/main/res/values'+locale+'/engagement.xml');
  for(const name of ['eng_open_challenge','eng_snooze','eng_open_notice']){
   const line=xml.split('\n').find(value=>value.includes('name="'+name+'"'));
   assert.ok(line,locale+':'+name);
   const value=line.slice(line.indexOf('>')+1,line.lastIndexOf('<'));
   assert.doesNotMatch(value,/(?<!\\)'/,locale+':'+name+' has an unescaped apostrophe');
  }
 }
 const french=read('mobile/android/app/src/main/res/values-fr/engagement.xml');
 assert.ok(french.includes(String.raw`Ouvrir l\'avis`), 'French action escapes apostrophe for AAPT2');
});
