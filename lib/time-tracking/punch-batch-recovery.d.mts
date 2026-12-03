export declare function sessionsToRepair(rows:{verdict?:string;work_session_id?:string|null;punch_type?:string}[]|null|undefined):{touched:string[];closed:string[]};
export declare const PUNCH_LOCK_WAITS_MS:number[];
export declare const PUNCH_LOCK_SECONDS:number;
export declare function busyRetryDelayMs(attempt:number):number;
