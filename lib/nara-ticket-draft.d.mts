export declare const NARA_TICKET_DRAFT_KEY:'garciloga:nara-ticket-draft';
export declare const NARA_TICKET_DRAFT_TTL_MS:number;
export type NaraTicketDraftFields=Readonly<{subject:string;description:string;category?:string|null;affectedModule?:string|null}>;
export type NaraTicketDraftContext={details:string[];category:string|null;affectedModule:string|null};
export declare function createNaraTicketDraft(userId:string,question:string,now?:number,context?:NaraTicketDraftContext):string|null;
export declare function parseNaraTicketDraft(raw:unknown,expectedUserId:string,now?:number):NaraTicketDraftFields|null;
