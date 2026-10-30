export type NaraTicketStatus = Readonly<{id:number;status:string}>;
export declare function normalizeNaraTicketStatuses(rows:unknown):NaraTicketStatus[];
