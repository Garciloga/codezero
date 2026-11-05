export type PublicMetaPage={
 id:string;name:string;instagramId:string|null;facebookReady:boolean;instagramReady:boolean;
 needsFacebookScopes:string[];needsInstagramScopes:string[];hasPublishingTask:boolean;
};
export type MetaCatalog={pages:PublicMetaPage[];secretTokens:Map<string,string>;truncated:boolean};
export declare const META_REQUIRED_SCOPES:Readonly<{facebook:readonly string[],instagram:readonly string[]}>;
export declare function inspectMetaPages(accounts:unknown,permissions:unknown):MetaCatalog;
export declare function validateSelectedAssets(catalog:MetaCatalog,pageId:unknown,networks:unknown):
 |{ok:false;reason:string;page?:never;token?:never;networks?:never}
 |{ok:true;page:PublicMetaPage;token:string;networks:string[];reason?:never};
