export type EnterpriseMembership={organization_id:string;user_id:string;active:boolean;role:string;learning_position_key:string|null};
export function legacyOrganizationAction(input:{
 action:string;actorId:string;targetId:string|null;membership:EnterpriseMembership|null
}):Readonly<{allowed:boolean;reason:string}>;
