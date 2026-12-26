export type StaffMember = {user_id: string; active: boolean};
export type StaffIdentity = {id: string; role: string; deleted_at?: string|null};
export declare function completeStaffScope(staff: readonly StaffMember[], profiles: readonly StaffIdentity[]): boolean;
export declare function editableStaffOnPage(staff: readonly StaffMember[], profiles: readonly StaffIdentity[]): StaffMember[];
