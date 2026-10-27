import {createHash} from 'node:crypto';
import {decide, learnerView, replay, type Command, type Metrics, type Scenario} from '../engine.ts';
import {requireLaboratoryPermission} from './access.ts';
import {canShowTeamChoices} from './seat-visibility.ts';
import {hasTeamActorCoverage} from './role-coverage.ts';
import {readWithFreshAuthorization} from './read-guard.ts';
import {editorialHash, type EditorialVersion} from './versioning.ts';
import type {LaboratoryAccessSource} from './contracts.ts';

/** The team's single shared state is always derived by Detroid's existing replay engine. */
export type TeamScope = {organizationId:string; teamId:string; assignmentId:string};
export type ActiveTeamMember = {
  userId:string; organizationId:string; teamId:string;
  profileActive:boolean; organizationActive:boolean; membershipActive:boolean;
  teamActive:boolean; teamMemberActive:boolean;
};
export interface TeamRosterSource {
  /** Load from trusted org/team tables on EVERY operation and inside DB transaction. */
  member(userId:string, orgId:string, teamId:string):Promise<ActiveTeamMember|null>;
}
export interface PublishedCorporateScenarioSource {
  /** Must be scoped on (org,team,scenarioId,version), never unscoped service-role. */
  version(scope:Pick<TeamScope,'organizationId'|'teamId'>, scenarioId:string, version:number):Promise<EditorialVersion|null>;
}
export type TeamSeat = {userId:string; fictionalActorId:string};
export type TeamAudit = {
  sequence:number; actorId:string; action:'create'|'activate'|'decide'|'close';
  requestId:string; scenarioVersion:number; at:string;
};
export type TeamContribution = {
  sequence:number; userId:string; fictionalActorId:string;
  nodeId:string; choiceId:string; requestId:string;
  metricChanges:Metrics; triggered:string[];
};
export type TeamReceipt = {assignmentId:string; revision:number; status:'pending'|'active'|'closed';
  node:string; finished:boolean; decisions:number};
export type TeamAggregate = TeamScope & {
  scenarioId:string; scenarioVersion:number; scenarioHash:string;
  revision:number; status:'pending'|'active'|'closed';
  seats:TeamSeat[];
  /** Only native Command is persisted, with an attributed contributor. */
  decisions:{userId:string; command:Command}[];
  audit:TeamAudit[];
  requests:Record<string,{actorId:string; fingerprint:string; receipt:TeamReceipt}>;
};
export interface TeamJournalRepository {
  /** SERIALIZABLE transaction/row lock required; org + team + assignment are all keyed.
   * Validate live membership/permissions in this same transaction in the DB adapter.
   * Roll back both audit and state on any throw. No client-side read/modify/write. */
  transaction<T>(scope:TeamScope, work:(current:TeamAggregate|null)=>Promise<{next:TeamAggregate; result:T}>):Promise<T>;
  /** Tenant-filtered and RLS-protected; must not return records from another org. */
  read(scope:TeamScope):Promise<TeamAggregate|null>;
}
const ID=/^[a-zA-Z0-9_-]{1,100}$/;
function validId(x:unknown):x is string {return typeof x==='string'&&ID.test(x)&&!['constructor','prototype','__proto__'].includes(x);}
function fail(code:string):never {throw Error(code);}
function assertScope(scope:TeamScope):void {
  if(!scope||!validId(scope.organizationId)||!validId(scope.teamId)||!validId(scope.assignmentId))fail('INVALID_TEAM_SCOPE');
}
function canonical(x:unknown):string {
  if(x===null||typeof x==='string'||typeof x==='boolean')return JSON.stringify(x);
  if(typeof x==='number'&&Number.isFinite(x))return JSON.stringify(x);
  if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';
  if(x&&typeof x==='object')return '{'+Object.keys(x).filter(k=>(x as Record<string,unknown>)[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical((x as Record<string,unknown>)[k])).join(',')+'}';
  fail('INVALID_TEAM_PAYLOAD');
}
function digest(x:unknown):string{return createHash('sha256').update(canonical(x)).digest('hex');}
function isActiveMember(m:ActiveTeamMember|null,userId:string,scope:TeamScope):boolean {
  return Boolean(m&&m.userId===userId&&m.organizationId===scope.organizationId&&m.teamId===scope.teamId&&
    m.profileActive===true&&m.organizationActive===true&&m.membershipActive===true&&m.teamActive===true&&m.teamMemberActive===true);
}
async function requireMember(roster:TeamRosterSource,userId:string,scope:TeamScope):Promise<void> {
  if(!validId(userId))fail('NOT_FOUND');
  let member:ActiveTeamMember|null;
  try{member=await roster.member(userId,scope.organizationId,scope.teamId);}catch{fail('TEAM_MEMBERSHIP_UNAVAILABLE');}
  if(!isActiveMember(member,userId,scope))fail('NOT_FOUND');
}
function validateSeats(seats:TeamSeat[], scenario:EditorialVersion):TeamSeat[] {
  if(!Array.isArray(seats)||seats.length<2||seats.length>20)fail('INVALID_TEAM_SEATS');
  const actors=new Set(scenario.content.actors.map(a=>a.id));
  const users=new Set<string>(),slots=new Set<string>();
  for(const seat of seats){
    if(!seat||!validId(seat.userId)||!validId(seat.fictionalActorId)||!actors.has(seat.fictionalActorId)||
      users.has(seat.userId)||slots.has(seat.fictionalActorId))fail('INVALID_TEAM_SEATS');
    users.add(seat.userId);slots.add(seat.fictionalActorId);
  }
  // The start node must be actionable by a participant; other nodes are checked at action time.
  if(!scenario.content.bindings.nodeActors[scenario.content.scenario.start]?.some(a=>slots.has(a)))fail('UNASSIGNED_START_NODE');
  if(!hasTeamActorCoverage(scenario.content.scenario,scenario.content.bindings.nodeActors,[...slots]))
    fail('UNASSIGNED_TEAM_NODE');
  return seats.map(s=>({userId:s.userId,fictionalActorId:s.fictionalActorId}));
}
function checkAggregate(row:TeamAggregate|null,scope:TeamScope):TeamAggregate|null {
  if(row&&(row.organizationId!==scope.organizationId||row.teamId!==scope.teamId||row.assignmentId!==scope.assignmentId||
      !Number.isSafeInteger(row.revision)||row.revision<1||!Array.isArray(row.decisions)||!Array.isArray(row.seats)||
      !Array.isArray(row.audit)||!row.requests||typeof row.requests!=='object'||
      !['pending','active','closed'].includes(row.status)|| !/^[a-f0-9]{64}$/.test(row.scenarioHash)||
      row.audit.length!==row.revision || row.decisions.length>row.revision ||
      row.decisions.some(d=>!row.seats.some(seat=>seat.userId===d.userId)) ||
      row.audit.some((event,i)=>event.sequence!==i+1)))fail('TEAM_STORE_CORRUPT');
  return row;
}
async function scenarioFor(source:PublishedCorporateScenarioSource,scope:TeamScope,row:{scenarioId:string;scenarioVersion:number;scenarioHash?:string},creation:boolean):Promise<EditorialVersion> {
  const v=await source.version(scope,row.scenarioId,row.scenarioVersion);
  if(!v||v.version!==row.scenarioVersion||v.content.id!==row.scenarioId||
      v.content.organizationId!==scope.organizationId||v.content.teamId!==scope.teamId||
      v.content.scenario.id!==row.scenarioId||v.content.scenario.version!==row.scenarioVersion||
      !['published',...(creation?[]:['archived'])].includes(v.state)||!v.publishedAt||
      !v.review?.privacyReviewed||v.review.decision!=='approve'||
      v.contentHash!==editorialHash(v.content)|| (row.scenarioHash!==undefined&&row.scenarioHash!==v.contentHash))fail('SCENARIO_UNAVAILABLE');
  return v;
}
function reply(row:TeamAggregate,s:Scenario):TeamReceipt {
  const state=replay(s,row.decisions.map(x=>x.command));
  return {assignmentId:row.assignmentId,revision:row.revision,status:row.status,node:state.node,finished:state.finished,decisions:state.events.length};
}
export function corporateTeamService(deps:{
  repository:TeamJournalRepository;
  access:LaboratoryAccessSource;
  roster:TeamRosterSource;
  scenarios:PublishedCorporateScenarioSource;
  clock?:()=>string;
}) {
  const now=deps.clock??(()=>new Date().toISOString());
  async function transact(
    actor:string,scope:TeamScope,request:{requestId:string;expectedRevision:number},
    action:'create'|'activate'|'decide'|'close', payload:{scenarioId?:string;scenarioVersion?:number;seats?:TeamSeat[];command?:Command}={}
  ):Promise<TeamReceipt>{
    assertScope(scope);
    if(!validId(actor)||!validId(request?.requestId)||!Number.isSafeInteger(request?.expectedRevision)||request.expectedRevision<0)fail('INVALID_TEAM_REQUEST');
    if(action==='decide'){
      await requireMember(deps.roster,actor,scope);
    }else{
      await requireLaboratoryPermission(deps.access,actor,scope,'assign');
    }
    return deps.repository.transaction(scope,async raw=>{
      // Revalidate INSIDE transaction, and SQL implementation must provide DB-side protection.
      if(action==='decide')await requireMember(deps.roster,actor,scope);
      else await requireLaboratoryPermission(deps.access,actor,scope,'assign');
      const current=checkAggregate(raw,scope);
      const signature=digest({actor,scope,request,action,payload});
      const prior=current&&Object.prototype.hasOwnProperty.call(current.requests,request.requestId)?current.requests[request.requestId]:null;
      if(prior){
        if(prior.actorId!==actor||prior.fingerprint!==signature)fail('IDEMPOTENCY_CONFLICT');
        return {next:structuredClone(current!),result:structuredClone(prior.receipt)};
      }
      if((current?.revision??0)!==request.expectedRevision)fail('REVISION_CONFLICT');
      let row:TeamAggregate,version:EditorialVersion;
      if(action==='create'){
        if(current)fail('TEAM_ASSIGNMENT_EXISTS');
        if(!validId(payload.scenarioId)||typeof payload.scenarioVersion!=='number'||!Number.isSafeInteger(payload.scenarioVersion)||payload.scenarioVersion<1)fail('INVALID_TEAM_REQUEST');
        version=await scenarioFor(deps.scenarios,scope,{scenarioId:payload.scenarioId,scenarioVersion:payload.scenarioVersion},true);
        const seats=validateSeats(payload.seats!,version);
        // Reject assignments with any inactive, wrong-tenant or non-team participants.
        for(const seat of seats)await requireMember(deps.roster,seat.userId,scope);
        row={...scope,scenarioId:payload.scenarioId,scenarioVersion:payload.scenarioVersion,
          scenarioHash:version.contentHash,seats,status:'pending',revision:0,decisions:[],audit:[],requests:Object.create(null)};
      }else{
        if(!current)fail('NOT_FOUND');
        row=structuredClone(current);
        version=await scenarioFor(deps.scenarios,scope,row,false);
        if(action==='activate'){
          if(row.status!=='pending')fail('INVALID_TEAM_TRANSITION');
          for(const seat of row.seats)await requireMember(deps.roster,seat.userId,scope);
          row.status='active';
        }else if(action==='decide'){
          if(row.status!=='active')fail('INVALID_TEAM_TRANSITION');
          const seat=row.seats.find(x=>x.userId===actor);
          if(!seat)fail('NOT_FOUND');
          const command=payload.command;
          if(!command||!validId(command.requestId)||command.requestId!==request.requestId)fail('INVALID_TEAM_COMMAND');
          const previous=row.decisions.map(x=>x.command);
          const state=replay(version.content.scenario,previous);
          if(!version.content.bindings.nodeActors[state.node]?.includes(seat.fictionalActorId))fail('TEAM_ROLE_NOT_ALLOWED');
          const clean:Command={requestId:command.requestId,node:command.node,choice:command.choice,
            reason:command.reason,confidence:command.confidence,assistance:command.assistance};
          const next=decide(version.content.scenario,previous,clean);
          if(next.events.length!==previous.length+1)fail('TEAM_DECISION_NOT_NEW');
          row.decisions.push({userId:actor,command:structuredClone(clean)});
        }else{
          if(row.status!=='active')fail('INVALID_TEAM_TRANSITION');
          if(!replay(version.content.scenario,row.decisions.map(x=>x.command)).finished)fail('TEAM_ATTEMPT_INCOMPLETE');
          row.status='closed';
        }
      }
      row.revision++;
      const instant=now();if(!Number.isFinite(Date.parse(instant)))fail('INVALID_TEAM_CLOCK');
      row.audit.push({sequence:row.revision,actorId:actor,action,requestId:request.requestId,scenarioVersion:row.scenarioVersion,at:instant});
      const result=reply(row,version.content.scenario);
      row.requests[request.requestId]={actorId:actor,fingerprint:signature,receipt:structuredClone(result)};
      // Recheck within the transaction after async scenario / roster lookups.
      if(action==='decide')await requireMember(deps.roster,actor,scope);
      else await requireLaboratoryPermission(deps.access,actor,scope,'assign');
      if(action==='create'||action==='activate')
        for(const seat of row.seats)await requireMember(deps.roster,seat.userId,scope);
      return {next:row,result};
    });
  }
  async function authorizedRead(actor:string,scope:TeamScope):Promise<{row:TeamAggregate;version:EditorialVersion}>{
    assertScope(scope);if(!validId(actor))fail('NOT_FOUND');
    const authorize=async(row?:TeamAggregate)=>{
      let privileged=false;
      try{await requireLaboratoryPermission(deps.access,actor,scope,'read');privileged=true;}
      catch(e){if(!(e instanceof Error)||e.message!=='NOT_FOUND')throw e;}
      if(!privileged){
        await requireMember(deps.roster,actor,scope);
        if(row&&!row.seats.some(s=>s.userId===actor))fail('NOT_FOUND');
      }
    };
    return readWithFreshAuthorization(
      async()=>{await authorize();},
      async()=>{
        const row=checkAggregate(await deps.repository.read(scope),scope);
        if(!row)fail('NOT_FOUND');
        const version=await scenarioFor(deps.scenarios,scope,row,false);
        return {row,version};
      },
      async({row})=>{await authorize(row);},
    );
  }
  return {
    create:(actor:string,scope:TeamScope,request:{requestId:string;expectedRevision:number},scenarioId:string,scenarioVersion:number,seats:TeamSeat[])=>
      transact(actor,scope,request,'create',{scenarioId,scenarioVersion,seats}),
    activate:(actor:string,scope:TeamScope,request:{requestId:string;expectedRevision:number})=>transact(actor,scope,request,'activate'),
    submit:(actor:string,scope:TeamScope,request:{requestId:string;expectedRevision:number},command:Command)=>transact(actor,scope,request,'decide',{command}),
    close:(actor:string,scope:TeamScope,request:{requestId:string;expectedRevision:number})=>transact(actor,scope,request,'close'),
    async view(actor:string,scope:TeamScope){
      const {row,version}=await authorizedRead(actor,scope);
      const safe=learnerView(version.content.scenario,row.decisions.map(x=>x.command));
      const own=row.seats.find(s=>s.userId===actor)?.fictionalActorId??null;
      const canChoose=canShowTeamChoices(row.status,safe.finished,safe.node,own,version.content.bindings.nodeActors);
      return {...safe,choices:canChoose?safe.choices:[],assignmentId:row.assignmentId,revision:row.revision,status:row.status,
        ownActorId:own,
        // No future nodes, team member identities, raw reasons or pending effects.
      };
    },
    async contributions(actor:string,scope:TeamScope):Promise<TeamContribution[]>{
      // Detailed contribution traces are for currently authorized lab readers only.
      await requireLaboratoryPermission(deps.access,actor,scope,'read');
      const {row,version}=await authorizedRead(actor,scope);
      const state=replay(version.content.scenario,row.decisions.map(x=>x.command));
      const contributions=state.events.map((event,i)=>({sequence:event.sequence,userId:row.decisions[i].userId,
        fictionalActorId:row.seats.find(s=>s.userId===row.decisions[i].userId)!.fictionalActorId,
        nodeId:event.node,choiceId:event.choice,requestId:event.requestId,
        metricChanges:Object.fromEntries(Object.keys(event.after).map(k=>[k,event.after[k]-event.before[k]])),
        triggered:[...event.triggered]}));
      await requireLaboratoryPermission(deps.access,actor,scope,'read');
      return contributions;
    },
  };
}
