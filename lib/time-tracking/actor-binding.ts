const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Call AFTER server authentication. The supplied ID can reject a stale page,
 * never select another employee or grant permission. Unversioned legacy callers remain supported during the client transition. */
export function attendanceActorError(expected:unknown,authenticatedUserId:string,requiresActor=false){
 if(expected===undefined||expected===null)return requiresActor?'PUNCH_ACTOR_REQUIRED':null;
 if(typeof expected!=='string'||!UUID.test(expected)||expected.toLowerCase()!==authenticatedUserId.toLowerCase())return 'ATTENDANCE_ACTOR_MISMATCH';
 return null;
}
