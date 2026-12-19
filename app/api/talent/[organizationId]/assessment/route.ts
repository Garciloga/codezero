import {TalentError} from "../../../../../lib/talent/core/index.ts";
import {invalid,text,uuid} from "../../../../../lib/talent/assessment/domain.ts";
import * as service from "../../../../../lib/talent/assessment/server";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
function failure(error:unknown) {
  const code=error instanceof TalentError?error.code:
    error instanceof Error&&error.message==="TALENT_INVALID_INPUT"?"TALENT_INVALID_INPUT":"TALENT_INVALID_INPUT";
  return Response.json({error:code},{status:code==="TALENT_FORBIDDEN"?403:code==="TALENT_NOT_FOUND"?404:
    code==="TALENT_VERSION_CONFLICT"?409:code==="TALENT_DISABLED"?404:400,headers});
}
type Context={params:Promise<{organizationId:string}>};
export async function GET(request:Request,{params}:Context) {
  try {
    const {organizationId:org}=await params, url=new URL(request.url);
    const action=url.searchParams.get("action"), run=url.searchParams.get("run")??"";
    await service.assessmentContext(org);
    if(action==="document") {
      const d=await service.downloadDocument(org,url.searchParams.get("id")??"");
      return new Response(Buffer.from(d.content_base64,"base64"),{headers:{...headers,"Content-Type":d.mime,
        "Content-Disposition":"attachment; filename*=UTF-8''"+encodeURIComponent(d.name)}});
    }
    if(action==="calendar") return new Response(await service.calendar(org,run),{headers:{...headers,
      "Content-Type":"text/calendar; charset=utf-8","Content-Disposition":'attachment; filename="interviews.ics"'}});
    if(action==="compare") return Response.json(await service.compareRuns(org,(url.searchParams.get("runs")??"").split(",")),{headers});
    return Response.json(await service.dossier(org,run),{headers});
  } catch(e) {return failure(e);}
}
async function limitedBody(request:Request) {
  if(Number(request.headers.get("content-length"))>6*1024*1024) invalid();
  const reader=request.body?.getReader(); if(!reader) invalid();
  const chunks:Uint8Array[]=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;
    if(size>6*1024*1024){await reader.cancel();invalid();}chunks.push(value);}
  return Buffer.concat(chunks);
}
export async function POST(request:Request,{params}:Context) {
  try {
    // Cookie-authenticated writes must come from the same origin.
    if(![new URL(request.url).origin,process.env.NEXT_PUBLIC_APP_URL?new URL(process.env.NEXT_PUBLIC_APP_URL).origin:null].filter(Boolean).includes(request.headers.get("origin")??"")) throw new TalentError("TALENT_FORBIDDEN");
    const {organizationId:org}=await params;
    await service.assessmentContext(org,true);
    const bytes=await limitedBody(request);
    if(request.headers.get("content-type")?.startsWith("multipart/form-data")) {
      const copy=new Request(request.url,{method:"POST",headers:request.headers,body:bytes});
      const form=await copy.formData(), file=form.get("file");
      if(!(file instanceof File)) invalid();
      await service.uploadDocument(org,uuid(form.get("applicationId")),file,form.get("shareable")==="true");
      return Response.json({ok:true},{headers});
    }
    if(bytes.length>512*1024) invalid();
    const body=JSON.parse(bytes.toString("utf8"));
    let result:unknown={ok:true};
    switch(body.action) {
      case "start": result={id:await service.startOfficial(org,uuid(body.applicationId),text(body.program,80))};break;
      case "start_version": result={id:await service.startRun(org,uuid(body.applicationId),uuid(body.rubricId))};break;
      case "rubric": result={id:await service.publishRubric(org,body.definition)};break;
      case "save": result=await service.saveReview(org,uuid(body.runId),body.expectedVersion,body.review);break;
      case "committee": await service.committeeVote(org,uuid(body.revisionId),text(body.recommendation,30),text(body.rationale,4000));break;
      case "schedule": await service.schedule(org,uuid(body.applicationId),text(body.date,60),body.duration);break;
      case "interview_status": await service.updateInterview(org,uuid(body.interviewId),text(body.status,30));break;
      case "export": result=await service.exportClient(org,uuid(body.runId),uuid(body.revisionId));break;
      default: invalid();
    }
    return Response.json(result,{headers});
  } catch(e){return failure(e);}
}
