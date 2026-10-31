export type NaraTicketClassification=Readonly<{category:string;module:string}>;
export declare function getNaraTicketFormClassification(
  draft:Readonly<{category?:string|null;affectedModule?:string|null}>|null|undefined,
  modules:ReadonlyArray<Readonly<{id:string;label:string}>>
):NaraTicketClassification;
