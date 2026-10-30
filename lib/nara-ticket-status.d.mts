export type NaraTicketStatus = Readonly<{id:number;status:string;nextStep:string;needsReply:boolean}>;
export declare function normalizeNaraTicketStatuses(rows:unknown):NaraTicketStatus[];
