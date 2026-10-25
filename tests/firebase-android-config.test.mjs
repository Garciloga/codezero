import {test} from 'node:test';
import assert from 'node:assert/strict';
import {firebaseAndroidProperties} from '../lib/firebase-android-config.mjs';
test('Android config accepts only the intended package and never a private service credential',()=>{
 const c={project_info:{project_id:'garciloga-test-only',project_number:'123456789'},client:[{client_info:{android_client_info:{package_name:'com.garciloga.android'},mobilesdk_app_id:'1:123456789:android:aabbccdd'},api_key:[{current_key:'public-android-config-value'}]}]};
 const p=firebaseAndroidProperties(c);assert.equal(p.fcmProjectId,'garciloga-test-only');
 assert.throws(()=>firebaseAndroidProperties({...c,type:'service_account',private_key:'not-a-key'}),/PRIVATE_CREDENTIAL_NOT_ALLOWED/);
 assert.throws(()=>firebaseAndroidProperties({...c,client:[]}),/INVALID_ANDROID_FIREBASE_CONFIG/);
 assert.throws(()=>firebaseAndroidProperties({...c,project_info:{...c.project_info,project_id:'../other'}}));
});
