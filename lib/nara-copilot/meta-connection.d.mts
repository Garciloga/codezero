export type MetaEnvStatus={configured:false;reason:string}|{configured:true;reason:'CONFIGURED';appId:string;apiVersion:string;redirectUri:string;configId:string};
export declare const META_SCOPES: readonly string[];
export declare const META_BUSINESS_CONFIG_ID:string;
export declare const META_CALLBACK_PATH:string;
export declare const META_ACCESS_STATUS: Readonly<{disabled:'NOT_CONFIGURED';ready:'READY_TO_AUTHORIZE'}>;
export declare function inspectMetaEnvironment(env?:Record<string,string|undefined>): MetaEnvStatus;
export declare function metaAuthorizationUrl(input:{appId:string;apiVersion:string;redirectUri:string;state:string;configId?:string}): string;
export declare function validOAuthState(value:unknown):value is string;
export declare function validMetaAuthorizationCode(value:unknown):value is string;
