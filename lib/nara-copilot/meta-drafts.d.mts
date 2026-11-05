export type MetaDraftNetwork='facebook'|'instagram';
export type MetaDraftStatus='pending_review'|'approved_hold'|'rejected'|'cancelled';
export type NormalizedMetaDraft={
 network:MetaDraftNetwork;
 caption:string;
 mediaUrl:string|null;
 scheduledAt:string;
 idempotencyKey:string;
};
export type MetaDraftInputResult={
 valid:boolean;
 issues:string[];
 normalized:NormalizedMetaDraft|null;
 canPublish:false;
};
export type MetaDraftConnection={
 status?:string|null;
 selected_networks?:string[]|null;
 selected_page_id?:string|null;
 selected_ig_id?:string|null;
 permissions_verified_at?:string|null;
 token_expires_at?:string|null;
}|null;
export type MetaDraftRow={
 id:string;
 network:MetaDraftNetwork;
 caption:string;
 media_url:string|null;
 scheduled_at:string;
 status:MetaDraftStatus;
 created_at:string;
 updated_at:string;
};
export type PublicMetaDraft={
 id:string;network:MetaDraftNetwork;caption:string;mediaUrl:string;
 scheduledAt:string;status:MetaDraftStatus;
 createdAt:string;updatedAt:string;
 canPublish:false;published:false;
};
export declare const META_DRAFT_STATES:readonly MetaDraftStatus[];
export declare function normalizeMetaDraft(body:unknown,now?:number):MetaDraftInputResult;
export declare function assessMetaDraftConnection(connection:MetaDraftConnection,network:MetaDraftNetwork,now?:number):string|null;
export declare function safeMetaDraft(row:MetaDraftRow):PublicMetaDraft;
