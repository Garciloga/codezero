export type DirectNetwork='facebook'|'instagram'|'linkedin'|'tiktok';
export type DirectDraft={
  network?:unknown;
  caption?:unknown;
  mediaUrl?:unknown;
  scheduledAt?:unknown;
};
export type DirectDraftResult={
  validDraft:boolean;
  canPublish:false;
  status:'PENDING_OFFICIAL_OAUTH'|'DRAFT_NEEDS_CORRECTION';
  network:DirectNetwork|null;
  provider:string|null;
  permission:string|null;
  requiresMedia:boolean|null;
  issues:string[];
  nextStep:'REGISTER_OFFICIAL_APP_AND_AUTHORIZE'|'CORRECT_DRAFT';
  persisted:false;
  published:false;
};
export declare const DIRECT_NETWORKS: Readonly<Record<DirectNetwork,Readonly<{
  label:string;
  mediaRequired:boolean;
  permission:string;
  provider:string;
}>>>;
export declare function assessDirectDraft(value:DirectDraft,now?:number):DirectDraftResult;
