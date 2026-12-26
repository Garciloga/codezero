export type ReviewerMembership={user_id:string;organization_id:string;active:boolean;role:string};
export function learningReviewerAccess(args:{
 platformRole:string|null|undefined;organizationId:string|null;
 membership:ReviewerMembership|null;userId:string
}):Readonly<{allowed:boolean;scope:string|null}>;
