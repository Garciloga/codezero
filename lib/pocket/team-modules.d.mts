export type PocketTeamRole='supervisor'|'manager'|'admin';
export declare function pocketTeamRole(role:string|null|undefined):PocketTeamRole|null;
export declare function pocketTeamModules(input:{organizationId:string|null;teamRole:PocketTeamRole|null;canViewTimeTracking:boolean;canEditTimeTracking:boolean}):{id:string;name:string;description:string;icon:string;href:string;category:'Mi equipo'}[];
