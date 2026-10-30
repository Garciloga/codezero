export type NaraTicketPrefill=Readonly<{
  subject:string;description:string;category?:string|null;affectedModule?:string|null;
}>;
export declare function consumeNaraTicketDraft(
  storage:Pick<Storage,'getItem'|'removeItem'>,
  hash:unknown,userId:string,now?:number
):NaraTicketPrefill|null;
