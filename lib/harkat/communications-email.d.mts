export declare const HARKAT_FROM:string;
export declare const HARKAT_REPLY_TO:string;
export declare const HARKAT_ATTACHMENT_BUCKET:string;
export declare const HARKAT_FILE_MAX_BYTES:number;
export declare const HARKAT_FILES_MAX_COUNT:number;
export declare const HARKAT_FILES_MAX_TOTAL:number;
export declare const HARKAT_FILE_TYPES:Readonly<Record<string,readonly string[]>>;
export declare function validHarkatFileMetadata(
 file:{name:string;type:string;size:number},placement?:'attachment'|'inline'
):boolean;
export declare function matchingFileSignature(type:string,bytes:Uint8Array):boolean;
export interface HarkatEmailAttachment{
 filename:string;mime_type:string;is_inline:boolean;content_id:string|null;
 base64?:string;
}
export declare function renderHarkatEmail(input:{
 body:string;category:string;attachments?:HarkatEmailAttachment[];
 unsubscribeUrl?:string|null;
}):{html:string;text:string};
export declare function createHarkatResendPayload(input:{
 to:string;subject:string;body:string;category:string;
 attachments?:HarkatEmailAttachment[];
 unsubscribeUrl?:string|null;
 jobId?:string|null;
 testId?:string|null;
}):{from:string;reply_to:string[];to:string[];subject:string;html:string;text:string;headers?:Record<string,string>;tags?:{name:string;value:string}[];attachments:{
 filename:string;content:string;content_id?:string|null
}[]};
