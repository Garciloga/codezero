import type {JobProfile} from '../competency-matrix.ts';
import type {canonicalCompetencyView} from '../detroid/competency-view.ts';
import type {CompetencyCatalogPort} from '../detroid/competency-catalog-port.ts';
import {proposeCareerGPSFromCanonical} from './career-gps-canonical.ts';
import {careerGPSLearningSuggestions} from './career-gps-catalog.ts';
import {validId} from './shared.ts';

/** Dependency-injected application service; production adapters must use a
 * signed-in user's Supabase JWT and RLS, never service_role. Not a permission
 * boundary by itself: readPerson MUST recheck subject/tenant membership. */
export type CareerGPSAuthorizedPerson = {
  readonly profile:JobProfile|null;
  readonly profiles:readonly JobProfile[];
  readonly competencyView:ReturnType<typeof canonicalCompetencyView>;
};
export type CareerGPSActivity = {readonly key:string;readonly title:string;readonly competencies:readonly string[];readonly href?:string};
export type CareerGPSDependencies<S> = {
  readPerson:(session:S,subjectUserId:string,organizationId:string,now:Date)=>Promise<CareerGPSAuthorizedPerson|null>;
  readCatalog:(session:S,organizationId:string,now:Date)=>Promise<CompetencyCatalogPort|null>;
  activities:(session:S,organizationId:string,now:Date)=>Promise<readonly CareerGPSActivity[]>|readonly CareerGPSActivity[];
};
export type CareerGPSView = {
  readonly positionKey:string;
  readonly positionVersion:number;
  readonly availablePositions:readonly {key:string;version:number}[];
  readonly readAt:string;
  readonly matrixRevision:string;
  readonly catalogRevision:string;
  readonly gaps:readonly {
    readonly competencyId:string;readonly targetLevel:number;
    readonly currentVerifiedLevel:number|null;readonly gap:number|null;
    readonly explanation:'UNKNOWN_EVIDENCE'|'BELOW_TARGET'|'TARGET_MET';
    readonly activities:readonly {key:string;title:string;href:string|null}[];
  }[];
  readonly isHiringRecommendation:false;
  readonly awardsCompetency:false;
};
export type CareerGPSReadResult=
  | {readonly ok:true;readonly value:CareerGPSView}
  | {readonly ok:false;readonly reason:'FORBIDDEN'|'INVALID_REQUEST'|'UNAVAILABLE'|'INVALID_EVIDENCE'};
const fail=(reason:Exclude<CareerGPSReadResult,{ok:true}>['reason']):CareerGPSReadResult=>({ok:false,reason});
const goodProfile=(p:JobProfile):boolean=>p&&validId(p.position_key)&&Number.isSafeInteger(p.version)&&p.version>=1;
const MAX_ACTIVITIES=500;

/** Strictly self-service, organization-scoped, server-read only.
 * No raw source evidence, personal identifiers or access tokens in response. */
export async function readOwnCareerGPS<S extends {user:{id:string}}>(
  session:S|null, input:{organizationId:string;targetPositionKey?:string;now?:Date},
  deps:CareerGPSDependencies<S>,
):Promise<CareerGPSReadResult>{
  if(!session?.user?.id||!validId(session.user.id))return fail('FORBIDDEN');
  if(!input||!validId(input.organizationId)||
     input.targetPositionKey!==undefined&&!validId(input.targetPositionKey)||
     !deps||typeof deps.readPerson!=='function'||typeof deps.readCatalog!=='function'||
     typeof deps.activities!=='function')return fail('INVALID_REQUEST');
  const now=input.now??new Date();
  if(!(now instanceof Date)||!Number.isFinite(now.getTime()))return fail('INVALID_REQUEST');
  try{
    // Each read goes through the user's RLS client; do not serve cached
    // snapshots of another organization or fetch a requested other user.
    const person=await deps.readPerson(session,session.user.id,input.organizationId,now);
    if(!person)return fail('FORBIDDEN');
    if(!Array.isArray(person.profiles)||!person.competencyView)return fail('INVALID_EVIDENCE');
    const scope=person.competencyView.context;
    if(input.organizationId==='personal'
        ? scope.kind!=='individual'||scope.id!==null
        : scope.kind!=='organization'||scope.id!==input.organizationId)return fail('INVALID_EVIDENCE');
    const profiles=new Map<string,JobProfile>();
    for(const profile of person.profiles){
      if(!goodProfile(profile))return fail('INVALID_EVIDENCE');
      const old=profiles.get(profile.position_key);
      if(!old||old.version<profile.version)profiles.set(profile.position_key,profile);
    }
    const targetKey=input.targetPositionKey??person.profile?.position_key??null;
    if(!targetKey)return fail('INVALID_EVIDENCE');
    const target=profiles.get(targetKey);
    if(!target)return fail('INVALID_REQUEST'); // No arbitrary client-authored target profile.
    const projection=proposeCareerGPSFromCanonical({
      organizationId:input.organizationId,subjectUserId:session.user.id,
      profile:target,view:person.competencyView,
    });
    if(!projection.ok)return fail('INVALID_EVIDENCE');
    const catalog=await deps.readCatalog(session,input.organizationId,now);
    if(!catalog||catalog.organizationId!==input.organizationId)return fail('UNAVAILABLE');
    const activities=await deps.activities(session,input.organizationId,now);
    if(!Array.isArray(activities)||activities.length>MAX_ACTIVITIES)return fail('UNAVAILABLE');
    const byKey=new Map<string,CareerGPSActivity>();
    for(const a of activities){
      if(!a||!validId(a.key)||typeof a.title!=='string'||a.title.trim().length===0||
         a.title.length>160||!Array.isArray(a.competencies)||byKey.has(a.key)||
         (a.href!==undefined&&(typeof a.href!=='string'||!a.href.startsWith('/role-training?')||
          a.href.length>500)))return fail('UNAVAILABLE');
      byKey.set(a.key,a);
    }
    const suggestions=careerGPSLearningSuggestions({
      organizationId:input.organizationId,draft:projection.value,catalog,
      candidateActivityKeys:[...byKey.keys()],matrixRevision:catalog.matrixRevision,
      catalogRevision:catalog.catalogRevision,
    });
    const suggestedByKey=new Map(suggestions.map(x=>[x.competencyId,x]));
    return {ok:true,value:{
      positionKey:target.position_key,positionVersion:target.version,
      availablePositions:[...profiles.values()].map(p=>({key:p.position_key,version:p.version})).sort((a,b)=>a.key.localeCompare(b.key,'en')),
      readAt:person.competencyView.readAt,matrixRevision:catalog.matrixRevision,
      catalogRevision:catalog.catalogRevision,
      gaps:projection.value.gaps.map(gap=>({
        competencyId:gap.competencyId,targetLevel:gap.targetLevel,
        currentVerifiedLevel:gap.currentVerifiedLevel,gap:gap.gap,
        explanation:gap.explanation,
        activities:(suggestedByKey.get(gap.competencyId)?.activities??[])
          .map(key=>({key,title:byKey.get(key)?.title??key,
            href:byKey.get(key)?.href??null})),
      })),
      isHiringRecommendation:false,awardsCompetency:false,
    }};
  }catch{
    // Do not echo SQL, profile data or internal stack traces to callers.
    return fail('UNAVAILABLE');
  }
}
