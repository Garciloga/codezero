/** Read-only prerequisite report. Does not download SDKs, sign, publish or claim a build succeeded. */
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
export function mobileBuildReadiness({root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),platform=process.platform,env=process.env,exists=fs.existsSync}={}){
 const executable=name=>(env.PATH??'').split(path.delimiter).some(dir=>exists(path.join(dir,name+(platform==='win32'?'.exe':''))));
 const sdk=[env.ANDROID_SDK_ROOT,env.ANDROID_HOME].filter(Boolean).find(dir=>exists(path.join(dir,'platforms/android-36/android.jar'))&&exists(path.join(dir,'build-tools')));
 const wrapper=exists(path.join(root,'mobile/android/gradle/wrapper/gradle-wrapper.jar'));
 const androidMissing=[...(!executable('java')&&!exists(path.join(env.JAVA_HOME??'/not-configured','bin/java'))?['Java JDK']:[]),...(!wrapper?['Gradle Wrapper JAR verificado']:[]),...(!sdk?['Android SDK 36 y build-tools (ANDROID_SDK_ROOT/ANDROID_HOME)']:[])];
 const iosMissing=[...(platform!=='darwin'?['macOS']:[]),...(['xcodebuild','xcodegen','xcrun','python3'].filter(name=>!executable(name)))];
 return {scope:'Prerequisites only; no compilation, signing or device validation',android:{state:androidMissing.length?'blocked':'prerequisites-detected',missing:androidMissing,next:'cd mobile/android && ./gradlew :app:assembleDebug :app:lintDebug --no-daemon',physicalDevice:executable('adb')?'adb detected; device connection not verified':'adb unavailable; physical acceptance pending'},ios:{state:iosMissing.length?'blocked':'prerequisites-detected',missing:iosMissing,next:'bash mobile/ios/build-ios.sh',signing:'Not inspected; required separately for a device/archive'}};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);if(args.some(a=>!['--strict'].includes(a))){console.error('Usage: node scripts/mobile-build-readiness.mjs [--strict]');process.exitCode=2;}
 else{const result=mobileBuildReadiness();console.log(JSON.stringify(result,null,2));if(args.includes('--strict')&&(result.android.state==='blocked'||result.ios.state==='blocked'))process.exitCode=1;}
}
