export type EditorialDecision='approved_hold'|'rejected'|'cancelled';
export type EditorialStatus='pending_review'|'approved_hold'|'rejected'|'cancelled';
export type NormalizedEditorialDecision={id:string;idempotencyKey:string;decision:EditorialDecision;reason:string|null};
export type EditorialValidation={
 valid:boolean;issues:string[];canPublish:false;normalized:NormalizedEditorialDecision|null;
};
export type PublicEditorialEvent={
 id:string;draftId:string;action:EditorialDecision|'created';fromStatus:EditorialStatus|null;
 toStatus:EditorialStatus;reason:string|null;at:string;canPublish:false;
};
export declare const EDITORIAL_DECISIONS:readonly EditorialDecision[];
export declare const EDITORIAL_STATUSES:readonly EditorialStatus[];
export declare function normalizeEditorialDecision(input:unknown):EditorialValidation;
export declare function canReviewMetaDraft(status:EditorialStatus,decision:EditorialDecision):boolean;
export declare function safeEditorialEvent(row:{
 id:string;draft_id:string;action:EditorialDecision|'created';
 from_status:EditorialStatus|null;to_status:EditorialStatus;
 review_note:string|null;occurred_at:string;
}):PublicEditorialEvent;
