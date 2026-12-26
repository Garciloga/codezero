export type PositionEvidenceScope={userId:string;organizationId:string;positionKey:string};
export type PositionEvidenceRecord={user_id:string;organization_id:string|null;activity_key:string};
export function scopedPositionEvidence<T extends PositionEvidenceRecord>(
 args:{scope:PositionEvidenceScope;items:readonly {key:string;position:string}[];evidence:readonly T[]}
):T[];