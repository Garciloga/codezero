export type NaraTicketPrefill=Readonly<{
  subject:string;description:string;category?:string|null;affectedModule?:string|null;
}>;
export declare function consumeNaraTicketDraft(
  storage:Pick<Storage,'getItem'|'removeItem'>,
  hash:unknown,userId:string,now?:number
):NaraTicketPrefill|null;

export type NaraDraftConsumption=Readonly<{
  status:'ready'|'not-requested'|'unavailable';
  draft:NaraTicketPrefill|null;
}>;
export declare function takeNaraTicketDraft(
  storage:Pick<Storage,'getItem'|'removeItem'>,
  hash:unknown,userId:string,now?:number
):NaraDraftConsumption;
