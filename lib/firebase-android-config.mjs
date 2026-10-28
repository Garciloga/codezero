/** Public Android app configuration only. A private service-account file is never a client config. */
export function firebaseAndroidProperties(config){
 if(!config||typeof config!=='object'||config.type==='service_account'||'private_key' in config)throw Error('PRIVATE_CREDENTIAL_NOT_ALLOWED');
 const info=config.project_info,client=config.client?.find(c=>c.client_info?.android_client_info?.package_name==='com.garciloga.android');
 const project=info?.project_id,sender=String(info?.project_number??''),app=client?.client_info?.mobilesdk_app_id,key=client?.api_key?.[0]?.current_key;
 if(typeof project!=='string'||!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project)||!/^\d{1,20}$/.test(sender)||typeof app!=='string'||!/^1:\d+:android:[a-f0-9]+$/i.test(app)||typeof key!=='string'||!/^[A-Za-z0-9_-]{16,100}$/.test(key))throw Error('INVALID_ANDROID_FIREBASE_CONFIG');
 return {fcmProjectId:project,fcmAppId:app,fcmApiKey:key,fcmSenderId:sender};
}
