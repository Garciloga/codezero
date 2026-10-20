// Read-model validation only. Authorization remains enforced by the server and RPC.
export function completeStaffScope(staff, profiles) {
  if (!Array.isArray(staff) || !Array.isArray(profiles) || staff.length !== profiles.length) return false;
  const staffIds = new Set();
  for (const row of staff) {
    if (!row || typeof row.user_id !== 'string' || !row.user_id.trim() || typeof row.active !== 'boolean' || staffIds.has(row.user_id)) return false;
    staffIds.add(row.user_id);
  }
  const seen = new Set();
  for (const profile of profiles) {
    if (!profile || typeof profile.id !== 'string' || !staffIds.has(profile.id) || seen.has(profile.id) ||
        typeof profile.role !== 'string' || !profile.role.trim() || profile.deleted_at != null) return false;
    seen.add(profile.id);
  }
  return seen.size === staffIds.size;
}

export function editableStaffOnPage(staff, profiles) {
  if (!completeStaffScope(staff, profiles)) return [];
  const roles = new Map(profiles.map(profile => [profile.id, profile.role]));
  return staff.filter(member => member.active === true && roles.get(member.user_id) !== 'owner');
}
