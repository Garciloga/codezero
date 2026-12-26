import {readFile,writeFile,rename} from 'node:fs/promises';
import {resolve} from 'node:path';
import {firebaseAndroidProperties} from '../lib/firebase-android-config.mjs';
const args=process.argv.slice(2),input=args.indexOf('--input'),output=args.indexOf('--output');
if(input<0||!args[input+1])throw Error('Use --input /secure/path/google-services.json [--check] [--output mobile/android/fcm.local.properties]');
const config=firebaseAndroidProperties(JSON.parse(await readFile(resolve(args[input+1]),'utf8')));
if(!args.includes('--check')){
 const target=resolve(output<0?'mobile/android/fcm.local.properties':args[output+1]);
 await writeFile(target+'.tmp',Object.entries(config).map(([key,value])=>key+'='+value).join('\n')+'\n',{mode:0o600});
 await rename(target+'.tmp',target);
}
console.log(args.includes('--check')?'Android Firebase configuration validated. No values printed.':'Android Firebase configuration saved to the ignored local properties file. No values printed.');
