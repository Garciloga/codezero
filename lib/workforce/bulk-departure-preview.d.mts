export type BulkSelection={target_id:string;successor_id?:string|null;reason:string};
export type BulkMember={organization_id:string;user_id:string;active:boolean;role:string;reports_to?:string|null};
export type BulkContext={organizationId:string;actorId:string;members:BulkMember[];used:number;seatLimit:number};
export type BulkPlan={ready:boolean;issues:{row:number|null;code:string}[];rows:{row:number;target_id:string;successor_id:string|null;reason:string}[];capacity:{usedBefore:number;usedAfter:number;seatLimit:number;availableAfter:number}|null};
export function previewBulkDepartures(rows:BulkSelection[],context:BulkContext):BulkPlan;
