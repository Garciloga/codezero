/** Commercial reconciliation preview only; NEVER use to authorize access. */
export function reviewPlan(catalog,mapping,request){
 if(!catalog||mapping?.catalogVersion!==catalog.version||mapping.grantEnabled!==false||!Array.isArray(mapping.modules)||mapping.modules.length!==catalog.modules.length||new Set(mapping.modules.map(m=>m.module)).size!==catalog.modules.length||catalog.modules.some(m=>!mapping.modules.some(r=>r.module===m.key))||mapping.modules.some(m=>m.grantEnabled!==false||m.certified!==false))throw Error("UNVERIFIED_MAPPING");
 if(!request||!["owner","admin","manager","supervisor","learner","employee"].includes(request.role)||request.activeMembership!==true||request.sameOrganization!==true||(request.internalOrganization!==true&&request.internalOrganization!==false)||(request.connectionError!==undefined&&request.connectionError!==false))return {status:"membership_unverified",proposedModules:[],grantedModules:[],canActivate:false};
 if(request.internalOrganization)return {status:"existing_internal_owner_policy",proposedModules:[],grantedModules:[],canActivate:false,preserveExistingRights:true};
 const p=catalog.plans.findIndex(x=>x.key===request.plan);
 if(p<0)return {status:"unknown_plan",proposedModules:[],grantedModules:[],canActivate:false,preserveExistingRights:true};
 const plan=catalog.plans[p];
 if(!Number.isSafeInteger(request.seats)||request.seats<plan.minSeats||request.seats>(plan.maxSeats??100000))throw Error("INVALID_SEAT_LIMIT");
 const proposed=catalog.modules.filter(m=>p===0?m.freeAccess==="limited":m.includedFrom!==null&&catalog.plans.findIndex(x=>x.key===m.includedFrom)>=0&&catalog.plans.findIndex(x=>x.key===m.includedFrom)<=p).map(m=>m.key);
 return {status:"review_required",plan:plan.key,seatLimit:request.seats,requiresIndividualSeatAssignment:p>0,proposedModules:proposed.map(key=>({...mapping.modules.find(m=>m.module===key),scope:p===0?"limited":"commercial_target"})),grantedModules:[],canActivate:false,preserveExistingRights:true};
}
