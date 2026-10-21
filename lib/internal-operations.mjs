// Navigation metadata only. Each route independently verifies authorization on the server.
export const INTERNAL_OPERATIONS = Object.freeze([
  {id:'finance',permission:'finance.view',titleKey:'financeModule',descriptionKey:'financeDesc',href:'/internal/finance'},
  {id:'team',permission:'staff.view',titleKey:'teamModule',descriptionKey:'teamDesc',href:'/internal/team',ownerOnly:true},
  {id:'support',permission:'support.view',titleKey:'supportModule',descriptionKey:'supportDesc',href:null},
  {id:'success',permission:'cs.view',titleKey:'csModule',descriptionKey:'modulePending',href:null},
  {id:'sales',permission:'sales.view',titleKey:'salesModule',descriptionKey:'modulePending',href:null},
  {id:'marketing',permission:'marketing.view',titleKey:'marketingModule',descriptionKey:'modulePending',href:null},
  {id:'academic',permission:'academic.view',titleKey:'academicModule',descriptionKey:'modulePending',href:null},
  {id:'engineering',permission:'engineering.view',descriptionKey:'modulePending',titleKey:'engineeringModule',href:null},
  {id:'audit',permission:'security.audit',titleKey:'auditModule',descriptionKey:'modulePending',href:null},
]);

export function visibleInternalOperations(permissions, owner = false) {
  const granted = permissions instanceof Set
    ? permissions : new Set(Array.isArray(permissions) ? permissions : []);
  const available = [];
  const planned = [];
  for (const module of INTERNAL_OPERATIONS) {
    if (!granted.has(module.permission)) continue;
    const accessible = Boolean(module.href && (!module.ownerOnly || owner));
    const item = {...module, href: accessible ? module.href : null};
    (accessible ? available : planned).push(item);
  }
  return {available, planned};
}
