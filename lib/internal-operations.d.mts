export type InternalModule = {
  id: string;
  permission: string;
  titleKey: 'financeModule'|'teamModule'|'supportModule'|'csModule'|'salesModule'|'marketingModule'|'academicModule'|'engineeringModule'|'auditModule';
  descriptionKey: 'financeDesc'|'teamDesc'|'supportDesc'|'csDesc'|'salesDesc'|'marketingDesc'|'academicDesc'|'engineeringDesc'|'auditDesc'|'modulePending';
  href: string|null;
  ownerOnly?: boolean;
};
export declare const INTERNAL_OPERATIONS: readonly InternalModule[];
export declare function visibleInternalOperations(permissions: ReadonlySet<string>|readonly string[], owner?: boolean, courseEditor?: boolean): {available: InternalModule[];planned: InternalModule[]};
