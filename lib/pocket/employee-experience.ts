/** Company-selected presentation is mandatory for employees, not an employee preference.
 * Platform operators and organization owners/admins retain their management workspace.
 * This never grants or revokes business-module permissions.
 */
export function employeePocketRequired({
  companyRole,platformRole,experience,paused,
}:{
  companyRole:string|null|undefined;
  platformRole:string|null|undefined;
  experience:'classic'|'pocket';
  paused:boolean;
}):boolean{
  if(paused||experience!=='pocket'||!companyRole)return false;
  if(companyRole==='owner'||companyRole==='admin')return false;
  if(platformRole==='owner'||platformRole==='admin')return false;
  return true;
}
