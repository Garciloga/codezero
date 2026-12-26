export type SeatEffect='ocupa'|'libera'|'cambia'|'sin cambio';
export declare const SEAT_HISTORY_ACTIONS:Record<string,{label:string;effect:SeatEffect}>;
export declare const SEAT_HISTORY_ACTION_KEYS:string[];
export declare function seatHistoryDetail(action:string,metadata:unknown):string;
export declare function seatBreakdownRows(b:{members?:number;invitations?:number;reserved?:number;withoutAccount?:number}|null|undefined):[string,number][];
